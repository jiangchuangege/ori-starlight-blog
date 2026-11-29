import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { deleteStoredUpload, publicUrlForKey, verifyUploadedObject } from "@/lib/storage";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";

export const runtime = "nodejs";

// Register a file that the browser uploaded directly to object storage via a
// presigned PUT. Verifies the object exists with the expected size, deduplicates
// by checksum, then creates the Media record.
export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`upload:${user.id}`, 60, 10 * 60_000);
    const body = await readJson<{ key?: string; originalName?: string; mimeType?: string; size?: number; checksum?: string; groupName?: string }>(request);
    const key = (body.key || "").trim();
    const originalName = (body.originalName || "").trim();
    const mimeType = (body.mimeType || "").trim();
    const size = Number(body.size);
    const checksum = (body.checksum || "").trim() || null;
    const groupName = (body.groupName || "default").trim().slice(0, 80) || "default";
    if (!key || !mimeType || !Number.isFinite(size) || size <= 0) throw new ApiError(400, "参数不完整");

    // Confirm the object landed in our bucket with the size the client claimed.
    const verified = await verifyUploadedObject(key, size);
    const effectiveMime = verified.contentType || mimeType;

    // The canonical URL is derived server-side from the key, so a client cannot
    // register an arbitrary foreign URL as a media asset.
    const url = publicUrlForKey(key);

    if (checksum) {
      const duplicate = await prisma.media.findFirst({ where: { checksum, deletedAt: null } });
      if (duplicate) {
        await deleteStoredUpload(url).catch(() => undefined);
        return ok({ ...duplicate, duplicate: true, message: "检测到相同文件，已复用媒体库中的现有文件" }, { requestId });
      }
    }

    try {
      const type = effectiveMime.startsWith("image/")
        ? "image"
        : effectiveMime.startsWith("audio/")
          ? "audio"
          : effectiveMime.startsWith("video/")
            ? "video"
            : "attachment";
      const filename = key.split("/").pop() || key;
      const media = await prisma.media.create({
        data: {
          filename,
          originalName: originalName.replace(/[\u0000-\u001f]/g, "").slice(0, 180) || filename,
          mimeType: effectiveMime,
          size,
          url,
          type,
          checksum,
          uploadedById: user.id,
          groupName,
          variants: "{}",
        },
      });
      await writeAudit({ action: "media.upload", targetType: "Media", targetId: media.id, detail: { filename: media.filename, mimeType: media.mimeType, size: media.size }, user, request });
      return ok(media, { status: 201, requestId });
    } catch (error) {
      await deleteStoredUpload(url).catch(() => undefined);
      throw error;
    }
  });
}
