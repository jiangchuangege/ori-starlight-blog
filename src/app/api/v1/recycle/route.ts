import { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { invalidateSessionUser, requireRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";
import { deleteStoredUpload } from "@/lib/storage";

const types = ["posts", "comments", "media", "music", "users"] as const;
type RecycleType = typeof types[number];
const RETENTION_DAYS = 30;
const labels: Record<RecycleType, string> = { posts: "文章", comments: "评论", media: "媒体", music: "音乐", users: "用户" };
const actionSchema = z.object({
  type: z.enum(types),
  action: z.enum(["restore", "permanent"]),
  ids: z.array(z.string().min(1).max(100)).min(1).max(50),
  confirmation: z.string().max(100).optional(),
});

type RecycleItem = {
  id: string;
  type: RecycleType;
  title: string;
  description: string;
  status: string;
  deletedAt: Date;
  expiresAt: Date;
  href?: string;
  meta?: string;
};

function expiresAt(deletedAt: Date) {
  return new Date(deletedAt.getTime() + RETENTION_DAYS * 86_400_000);
}

async function loadItems(type: RecycleType, search: string, skip: number, take: number): Promise<{ items: RecycleItem[]; total: number }> {
  const contains = search ? { contains: search } : undefined;
  if (type === "posts") {
    const where = { deletedAt: { not: null }, ...(contains ? { OR: [{ title: contains }, { slug: contains }] } : {}) };
    const [rows, total] = await Promise.all([
      prisma.post.findMany({ where, select: { id: true, title: true, slug: true, status: true, deletedAt: true, author: { select: { username: true } } }, orderBy: { deletedAt: "desc" }, skip, take }),
      prisma.post.count({ where }),
    ]);
    return { total, items: rows.flatMap((row) => row.deletedAt ? [{ id: row.id, type, title: row.title, description: `/${row.slug}`, status: row.status, deletedAt: row.deletedAt, expiresAt: expiresAt(row.deletedAt), meta: `作者：${row.author.username}` }] : []) };
  }
  if (type === "comments") {
    const where = { deletedAt: { not: null }, ...(contains ? { OR: [{ content: contains }, { nickname: contains }, { email: contains }] } : {}) };
    const [rows, total] = await Promise.all([
      prisma.comment.findMany({ where, select: { id: true, content: true, nickname: true, status: true, deletedAt: true, post: { select: { title: true, slug: true } } }, orderBy: { deletedAt: "desc" }, skip, take }),
      prisma.comment.count({ where }),
    ]);
    return { total, items: rows.flatMap((row) => row.deletedAt ? [{ id: row.id, type, title: row.nickname, description: row.content.slice(0, 180), status: row.status, deletedAt: row.deletedAt, expiresAt: expiresAt(row.deletedAt), href: `/posts/${row.post.slug}#comments`, meta: `来源：${row.post.title}` }] : []) };
  }
  if (type === "media") {
    const where = { deletedAt: { not: null }, ...(contains ? { OR: [{ originalName: contains }, { filename: contains }] } : {}) };
    const [rows, total] = await Promise.all([
      prisma.media.findMany({ where, select: { id: true, originalName: true, url: true, mimeType: true, size: true, deletedAt: true }, orderBy: { deletedAt: "desc" }, skip, take }),
      prisma.media.count({ where }),
    ]);
    return { total, items: rows.flatMap((row) => row.deletedAt ? [{ id: row.id, type, title: row.originalName, description: row.url, status: row.mimeType, deletedAt: row.deletedAt, expiresAt: expiresAt(row.deletedAt), meta: `${(row.size / 1024).toFixed(1)} KB` }] : []) };
  }
  if (type === "music") {
    const where = { deletedAt: { not: null }, ...(contains ? { OR: [{ name: contains }, { artist: contains }, { album: contains }] } : {}) };
    const [rows, total] = await Promise.all([
      prisma.music.findMany({ where, select: { id: true, name: true, artist: true, enabled: true, deletedAt: true }, orderBy: { deletedAt: "desc" }, skip, take }),
      prisma.music.count({ where }),
    ]);
    return { total, items: rows.flatMap((row) => row.deletedAt ? [{ id: row.id, type, title: row.name, description: row.artist, status: row.enabled ? "enabled" : "disabled", deletedAt: row.deletedAt, expiresAt: expiresAt(row.deletedAt), meta: "恢复后保持停用，需手动启用" }] : []) };
  }
  const where = { deletedAt: { not: null }, ...(contains ? { OR: [{ username: contains }, { email: contains }] } : {}) };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, select: { id: true, username: true, email: true, role: true, status: true, deletedAt: true }, orderBy: { deletedAt: "desc" }, skip, take }),
    prisma.user.count({ where }),
  ]);
  return { total, items: rows.flatMap((row) => row.deletedAt ? [{ id: row.id, type, title: row.username, description: row.email, status: row.status, deletedAt: row.deletedAt, expiresAt: expiresAt(row.deletedAt), meta: `角色：${row.role}；恢复后保持停用` }] : []) };
}

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    await requireRole("admin");
    const params = request.nextUrl.searchParams;
    const requested = params.get("type") || "posts";
    const type = (types as readonly string[]).includes(requested) ? requested as RecycleType : "posts";
    const search = (params.get("search") || "").trim().slice(0, 100);
    const { page, pageSize, skip, take } = getPagination(params, 20);
    const [result, posts, comments, media, music, users] = await Promise.all([
      loadItems(type, search, skip, take),
      prisma.post.count({ where: { deletedAt: { not: null } } }),
      prisma.comment.count({ where: { deletedAt: { not: null } } }),
      prisma.media.count({ where: { deletedAt: { not: null } } }),
      prisma.music.count({ where: { deletedAt: { not: null } } }),
      prisma.user.count({ where: { deletedAt: { not: null } } }),
    ]);
    return ok({ ...listData(result.items), counts: { posts, comments, media, music, users }, retentionDays: RETENTION_DAYS }, { requestId, pagination: paginationOf(page, pageSize, result.total) });
  });
}

async function restore(type: RecycleType, id: string) {
  if (type === "posts") {
    const post = await prisma.post.findFirst({ where: { id, deletedAt: { not: null } }, select: { slug: true } });
    if (!post) throw new ApiError(404, "文章不在回收站中");
    const conflict = await prisma.post.findFirst({ where: { id: { not: id }, slug: post.slug, deletedAt: null }, select: { id: true } });
    if (conflict) throw new ApiError(409, "该文章的 Slug 已被其他文章使用，请先处理冲突后再恢复");
    await prisma.post.update({ where: { id }, data: { deletedAt: null, status: "draft", reviewStatus: "draft", scheduledAt: null, unpublishAt: null } });
    return;
  }
  if (type === "comments") {
    const result = await prisma.comment.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, status: "pending" } });
    if (!result.count) throw new ApiError(404, "评论不在回收站中");
    return;
  }
  if (type === "media") {
    const result = await prisma.media.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null } });
    if (!result.count) throw new ApiError(404, "媒体不在回收站中");
    return;
  }
  if (type === "music") {
    const result = await prisma.music.updateMany({ where: { id, deletedAt: { not: null } }, data: { deletedAt: null, enabled: false } });
    if (!result.count) throw new ApiError(404, "音乐不在回收站中");
    return;
  }
  const user = await prisma.user.findFirst({ where: { id, deletedAt: { not: null } }, select: { username: true, email: true } });
  if (!user) throw new ApiError(404, "用户不在回收站中");
  const conflict = await prisma.user.findFirst({ where: { id: { not: id }, deletedAt: null, OR: [{ username: user.username }, { email: user.email }] }, select: { id: true } });
  if (conflict) throw new ApiError(409, "该用户的用户名或邮箱已被使用，请先处理账号冲突");
  await prisma.user.update({ where: { id }, data: { deletedAt: null, status: "disabled" } });
  await invalidateSessionUser(id);
}

async function permanentDelete(type: RecycleType, id: string, actorId: string) {
  if (type === "posts") {
    const item = await prisma.post.findFirst({ where: { id, deletedAt: { not: null } }, select: { id: true } });
    if (!item) throw new ApiError(404, "文章不在回收站中");
    await prisma.post.delete({ where: { id } });
    return "文章及其版本、附件和互动记录已删除";
  }
  if (type === "comments") {
    const item = await prisma.comment.findFirst({ where: { id, deletedAt: { not: null } }, select: { id: true } });
    if (!item) throw new ApiError(404, "评论不在回收站中");
    await prisma.comment.delete({ where: { id } });
    return "评论已删除，子评论保留并转为顶级评论";
  }
  if (type === "media") {
    const item = await prisma.media.findFirst({ where: { id, deletedAt: { not: null } }, select: { id: true, url: true } });
    if (!item) throw new ApiError(404, "媒体不在回收站中");
    await prisma.media.delete({ where: { id } });
    await deleteStoredUpload(item.url).catch(() => undefined);
    return "媒体记录已删除；若本地文件已失联，不影响其他内容";
  }
  if (type === "music") {
    const item = await prisma.music.findFirst({ where: { id, deletedAt: { not: null } }, select: { id: true } });
    if (!item) throw new ApiError(404, "音乐不在回收站中");
    await prisma.music.delete({ where: { id } });
    return "音乐记录已删除，媒体库中的独立文件不会被连带删除";
  }
  if (id === actorId) throw new ApiError(400, "不能彻底删除当前登录账号");
  const item = await prisma.user.findFirst({ where: { id, deletedAt: { not: null } }, select: { id: true, username: true } });
  if (!item) throw new ApiError(404, "用户不在回收站中");
  const [postCount, mediaCount] = await Promise.all([prisma.post.count({ where: { authorId: id } }), prisma.media.count({ where: { uploadedById: id } })]);
  if (postCount || mediaCount) throw new ApiError(409, `该用户仍关联 ${postCount} 篇文章和 ${mediaCount} 个媒体文件，请先转移归属`);
  await prisma.user.delete({ where: { id } });
  return "用户已彻底删除";
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    const input = actionSchema.parse(await readJson(request));
    if (input.action === "permanent" && input.confirmation !== "彻底删除") throw new ApiError(400, "请输入“彻底删除”完成二次确认");
    const ids = [...new Set(input.ids)];
    const results: Array<{ id: string; ok: boolean; message: string; retryable: boolean }> = [];
    for (const id of ids) {
      try {
        const message = input.action === "restore"
          ? await restore(input.type, id).then(() => input.type === "posts" ? "已恢复为草稿" : ["comments"].includes(input.type) ? "已恢复为待审核" : ["music", "users"].includes(input.type) ? "已恢复并保持停用" : "已恢复")
          : await permanentDelete(input.type, id, actor.id);
        await writeAudit({ action: `recycle.${input.action}`, targetType: input.type, targetId: id, detail: { resource: labels[input.type], result: "success", message }, user: actor, request });
        results.push({ id, ok: true, message, retryable: false });
      } catch (error) {
        const message = error instanceof ApiError ? error.message : "操作失败，请稍后重试";
        results.push({ id, ok: false, message, retryable: !(error instanceof ApiError && error.status >= 400 && error.status < 500) });
      }
    }
    const succeeded = results.filter((item) => item.ok).length;
    const failed = results.length - succeeded;
    return ok({ results, succeeded, failed, message: failed ? `成功 ${succeeded} 项，失败 ${failed} 项；失败项未被其他成功操作回滚` : `已完成 ${succeeded} 项操作` }, { requestId });
  });
}
