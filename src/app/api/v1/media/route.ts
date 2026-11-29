import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { storeUpload, deleteStoredUpload } from "@/lib/storage";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";
import { getSetting } from "@/lib/settings";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    await requireRole("editor");
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 18);
    const search = (params.get("search") || "").trim().slice(0, 100);
    const groupName = (params.get("groupName") || "").trim().slice(0, 80);
    const trash = params.get("trash") === "true";
    const where: Prisma.MediaWhereInput = { deletedAt: trash ? { not: null } : null };
    const type = params.get("type") || "";
    if (["image", "video", "audio", "attachment"].includes(type)) where.type = type;
    if (groupName) where.groupName = groupName;
    if (search) where.OR = [{ originalName: { contains: search } }, { filename: { contains: search } }];
    const sort = params.get("sort") || "latest";
    const orderBy: Prisma.MediaOrderByWithRelationInput = sort === "oldest"
      ? { createdAt: "asc" }
      : sort === "name"
        ? { originalName: "asc" }
        : sort === "size"
          ? { size: "desc" }
          : { createdAt: "desc" };
    const [items, total, groupRows] = await Promise.all([
      prisma.media.findMany({ where, orderBy, skip, take }),
      prisma.media.count({ where }),
      prisma.media.findMany({ where: { deletedAt: trash ? { not: null } : null }, select: { groupName: true }, distinct: ["groupName"] }),
    ]);
    const groups = groupRows.map((item) => item.groupName).filter(Boolean).sort((a, b) => a.localeCompare(b, "zh-CN"));
    return ok({ ...listData(items), groups }, { requestId, pagination: paginationOf(page, pageSize, total) });
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`upload:${user.id}`, 60, 10 * 60_000);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "请选择需要上传的文件");
    const [webp, avif, keepOriginal, maxWidth, watermarkEnabled, watermarkText, watermarkPosition, watermarkOpacity] = await Promise.all([
      getSetting("webpEnabled"), getSetting("avifEnabled"), getSetting("keepOriginalImage"), getSetting("imageMaxWidth"),
      getSetting("watermarkEnabled"), getSetting("watermarkText"), getSetting("watermarkPosition"), getSetting("watermarkOpacity"),
    ]);
    const stored = await storeUpload(file, {
      format: avif === "true" ? "avif" : webp === "true" ? "webp" : "original",
      keepOriginal: keepOriginal === "true", maxWidth: Number(maxWidth) || 2400,
      watermark: watermarkEnabled === "true" ? { text: watermarkText, position: watermarkPosition, opacity: Number(watermarkOpacity) || 0.35 } : null,
    });
    const duplicate = stored.checksum ? await prisma.media.findFirst({ where: { checksum: stored.checksum, deletedAt: null } }) : null;
    if (duplicate) {
      await deleteStoredUpload(stored.url).catch(() => undefined);
      return ok({ ...duplicate, duplicate: true, message: "检测到相同文件，已复用媒体库中的现有文件" }, { requestId });
    }
    try {
      const media = await prisma.media.create({ data: { filename: stored.filename, originalName: stored.originalName, mimeType: stored.mimeType, size: stored.size, url: stored.url, type: stored.type, checksum: stored.checksum, uploadedById: user.id, groupName: String(form.get("groupName") || "default").trim().slice(0, 80) || "default", width: stored.width || null, height: stored.height || null, variants: stored.variants || "{}" } });
      await writeAudit({ action: "media.upload", targetType: "Media", targetId: media.id, detail: { filename: media.filename, mimeType: media.mimeType, size: media.size }, user, request });
      return ok(media, { status: 201, requestId });
    } catch (error) {
      await deleteStoredUpload(stored.url).catch(() => undefined);
      throw error;
    }
  });
}
