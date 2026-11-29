import { NextRequest } from "next/server";
import { ApiError, handleApi, listData, ok, readJson } from "@/lib/api";
import { getSession, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { assertSameOrigin, enforceRateLimit, sanitizePlainText } from "@/lib/security";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

const MAX_GALLERIES = 8;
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

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    const user = await getSession();
    if (!user || (user.role !== "editor" && user.role !== "admin")) throw new ApiError(403, "无权限查看图库");
    const post = await findPost((await context.params).id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能查看自己的文章");
    const items = await prisma.postGallery.findMany({ where: { postId: post.id }, orderBy: { sort: "asc" } });
    return ok(listData(items), { requestId, cache: "none" });
  });
}

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`gallery:${user.id}`, 60, 10 * 60_000);
    const post = await findPost((await context.params).id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能给自己的文章管理图库");
    const body = await readJson<{ title?: unknown; images?: unknown; sort?: unknown }>(request);
    const images = normalizeImages(body.images);
    if (await prisma.postGallery.count({ where: { postId: post.id } }) >= MAX_GALLERIES) throw new ApiError(400, `每篇文章最多 ${MAX_GALLERIES} 个图库`);
    const sort = typeof body.sort === "number" && Number.isFinite(body.sort) ? body.sort : await prisma.postGallery.count({ where: { postId: post.id } });
    const gallery = await prisma.postGallery.create({ data: { postId: post.id, title: typeof body.title === "string" ? sanitizePlainText(body.title, 80) : "", images: JSON.stringify(images), sort } });
    await writeAudit({ action: "gallery.create", targetType: "Post", targetId: post.id, detail: { galleryId: gallery.id, count: images.length }, user, request });
    return ok(gallery, { status: 201, requestId });
  });
}
