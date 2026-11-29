import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { assertSameOrigin, enforceRateLimit, sanitizePlainText } from "@/lib/security";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; galleryId: string }> };

const MAX_IMAGES = 30;

type ImageInput = { url?: unknown; alt?: unknown; caption?: unknown };

function normalizeImages(raw: unknown): Array<{ url: string; alt: string; caption: string }> {
  if (!Array.isArray(raw)) throw new ApiError(400, "图库图片必须是数组");
  if (raw.length > MAX_IMAGES) throw new ApiError(400, `单个图库最多 ${MAX_IMAGES} 张图片`);
  return raw.map((item, index) => {
    const it = item as ImageInput;
    if (!it || typeof it.url !== "string" || !it.url.trim()) throw new ApiError(400, `第 ${index + 1} 张图片缺少有效地址`);
    return {
      url: it.url.trim(),
      alt: typeof it.alt === "string" ? sanitizePlainText(it.alt, 120) : "",
      caption: typeof it.caption === "string" ? sanitizePlainText(it.caption, 200) : "",
    };
  });
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`gallery:${user.id}`, 60, 10 * 60_000);
    const { id, galleryId } = await context.params;
    const post = await findPost(id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能给自己的文章管理图库");
    const gallery = await prisma.postGallery.findFirst({ where: { id: galleryId, postId: post.id } });
    if (!gallery) throw new ApiError(404, "图库不存在");
    const body = await readJson<{ title?: unknown; images?: unknown; sort?: unknown }>(request);
    const data: { title?: string; images?: string; sort?: number } = {};
    if (body.title !== undefined) data.title = typeof body.title === "string" ? sanitizePlainText(body.title, 80) : "";
    if (body.images !== undefined) data.images = JSON.stringify(normalizeImages(body.images));
    if (body.sort !== undefined && typeof body.sort === "number" && Number.isFinite(body.sort)) data.sort = body.sort;
    const updated = await prisma.postGallery.update({ where: { id: gallery.id }, data });
    await writeAudit({ action: "gallery.update", targetType: "Post", targetId: post.id, detail: { galleryId: gallery.id }, user, request });
    return ok(updated, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`gallery:${user.id}`, 60, 10 * 60_000);
    const { id, galleryId } = await context.params;
    const post = await findPost(id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能给自己的文章管理图库");
    const gallery = await prisma.postGallery.findFirst({ where: { id: galleryId, postId: post.id } });
    if (!gallery) throw new ApiError(404, "图库不存在");
    await prisma.postGallery.delete({ where: { id: gallery.id } });
    await writeAudit({ action: "gallery.delete", targetType: "Post", targetId: post.id, detail: { galleryId: gallery.id }, user, request });
    return ok({ id: gallery.id }, { requestId });
  });
}
