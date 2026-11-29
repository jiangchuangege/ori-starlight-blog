import { NextRequest } from "next/server";
import { ApiError, handleApi, listData, ok } from "@/lib/api";
import { getSession, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { deleteStoredUpload, storeUpload } from "@/lib/storage";
import { assertSameOrigin, enforceRateLimit, sanitizePlainText } from "@/lib/security";
import { assertPostReadable } from "@/lib/post-visibility";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    const user = await getSession();
    const post = await findPost((await context.params).id);
    await assertPostReadable(post, user);
    const items = await prisma.attachment.findMany({ where: { postId: post.id }, orderBy: { createdAt: "desc" } });
    return ok(listData(items), { requestId, cache: user || post.visibility !== "public" ? "none" : "public" });
  });
}

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`attachment:${user.id}`, 30, 10 * 60_000);
    const post = await findPost((await context.params).id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能给自己的文章上传附件");
    if (await prisma.attachment.count({ where: { postId: post.id } }) >= 20) throw new ApiError(400, "每篇文章最多保留 20 个附件");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "请选择附件文件");
    const stored = await storeUpload(file);
    if (stored.type !== "attachment") {
      await deleteStoredUpload(stored.url).catch(() => undefined);
      throw new ApiError(415, "文章附件仅支持 PDF、ZIP、DOCX、TXT、Markdown、CSV、SRT 和 VTT");
    }
    try {
      const result = await prisma.$transaction(async (tx) => {
        const media = await tx.media.create({ data: { filename: stored.filename, originalName: stored.originalName, mimeType: stored.mimeType, size: stored.size, url: stored.url, type: "attachment", checksum: stored.checksum, uploadedById: user.id, groupName: `post:${post.id}` } });
        return tx.attachment.create({ data: { postId: post.id, name: sanitizePlainText(String(form.get("name") || stored.originalName), 180), url: stored.url, mimeType: stored.mimeType, size: stored.size } });
      });
      await writeAudit({ action: "attachment.upload", targetType: "Post", targetId: post.id, detail: { attachmentId: result.id, name: result.name, size: result.size, mimeType: result.mimeType }, user, request });
      return ok(result, { status: 201, requestId });
    } catch (error) {
      await deleteStoredUpload(stored.url).catch(() => undefined);
      throw error;
    }
  });
}
