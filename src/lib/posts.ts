import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { ApiError } from "./api";
import { makeExcerpt, readingTime, slugify, toDate } from "./utils";
import { getSetting } from "./settings";
import type { postPatchSchema, postSchema } from "./validators";
import type { z } from "zod";

async function autoExcerptLength(): Promise<number> {
  const configured = Number(await getSetting("autoExcerptLength"));
  if (!Number.isFinite(configured) || configured <= 0) return 240;
  return Math.min(600, Math.max(80, Math.round(configured)));
}

export const postListInclude = {
  category: true,
  series: true,
  tags: { include: { tag: true } },
  author: { select: { id: true, username: true, avatar: true } },
  _count: { select: { comments: true, favorites: true } },
} satisfies Prisma.PostInclude;

export const postInclude = {
  ...postListInclude,
  author: { select: { id: true, username: true, avatar: true, bio: true, socialLinks: true } },
  attachments: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.PostInclude;

type Actor = { id: string; role: "admin" | "editor" | "user" };
type Db = typeof prisma | Prisma.TransactionClient;

export async function findPost(identifier: string, db: Db = prisma) {
  const post = await db.post.findFirst({ where: { OR: [{ id: identifier }, { slug: identifier }], deletedAt: null }, include: postInclude });
  if (!post) throw new ApiError(404, "文章不存在");
  return post;
}

export async function syncTagCounts(tagIds: string[], db: Db = prisma) {
  await Promise.all([...new Set(tagIds)].map(async (tagId) => {
    const count = await db.postTag.count({ where: { tagId, post: { deletedAt: null } } });
    await db.tag.update({ where: { id: tagId }, data: { count } });
  }));
}

async function validateRelations(input: { categoryId?: string | null; seriesId?: string | null; tagIds?: string[] }, db: Db = prisma) {
  if (input.categoryId && !await db.category.findUnique({ where: { id: input.categoryId }, select: { id: true } })) throw new ApiError(400, "所选分类不存在，请重新选择");
  if (input.seriesId && !await db.series.findFirst({ where: { id: input.seriesId, deletedAt: null }, select: { id: true } })) throw new ApiError(400, "所选系列不存在，请重新选择");
  if (input.tagIds?.length) {
    const count = await db.tag.count({ where: { id: { in: [...new Set(input.tagIds)] } } });
    if (count !== new Set(input.tagIds).size) throw new ApiError(400, "部分标签不存在，请刷新后重新选择");
  }
}

function assertPublishPermission(status: string, actor?: Actor) {
  if (actor?.role === "editor" && ["published", "scheduled"].includes(status)) throw new ApiError(403, "editor 请提交审核，由 admin 发布或定时发布");
  if (actor?.role === "user") throw new ApiError(403, "普通用户不能管理文章");
}

async function passwordData(visibility: string | undefined, password: string | null | undefined) {
  if (visibility !== "password") return undefined;
  if (!password) return undefined;
  return { upsert: { create: { passwordHash: await bcrypt.hash(password, 12) }, update: { passwordHash: await bcrypt.hash(password, 12) } } };
}

export async function createPost(input: z.infer<typeof postSchema>, authorId: string, actor?: Actor, db: Db = prisma) {
  const slug = slugify(input.slug || input.title);
  const status = input.status || "draft";
  assertPublishPermission(status, actor);
  await validateRelations(input, db);
  if (status === "scheduled" && (!input.scheduledAt || new Date(input.scheduledAt).getTime() <= Date.now())) throw new ApiError(400, "定时发布时间必须晚于当前时间");
  if (input.visibility === "password" && !input.accessPassword) throw new ApiError(400, "密码文章必须设置访问密码");
  const publishedAt = status === "published" ? toDate(input.publishedAt) || new Date() : toDate(input.publishedAt);
  const excerpt = input.excerpt?.trim() || makeExcerpt(input.content, await autoExcerptLength());
  const access = await passwordData(input.visibility, input.accessPassword);
  return db.post.create({
    data: {
      title: input.title, slug, content: input.content,
      excerpt, cover: input.cover || null, status, publishedAt: publishedAt || null,
      scheduledAt: toDate(input.scheduledAt) || null, unpublishAt: toDate(input.unpublishAt) || null,
      visibility: input.visibility || "public", allowComments: input.allowComments ?? true, allowLikes: input.allowLikes ?? true,
      reviewStatus: input.reviewStatus || (status === "pending" ? "pending" : status === "published" ? "approved" : "draft"),
      reviewNote: input.reviewNote || "", submittedAt: status === "pending" ? new Date() : null,
      reviewedAt: status === "published" ? new Date() : null, reviewedById: status === "published" ? actor?.id || authorId : null,
      copyright: input.copyright || "original", license: input.license || "all-rights-reserved", sourceUrl: input.sourceUrl || null,
      seriesId: input.seriesId || null, seriesOrder: input.seriesOrder || 0, translationKey: input.translationKey || null,
      pinned: input.pinned || false, readingTime: input.readingTime || readingTime(input.content),
      seoTitle: input.seoTitle || null, seoDescription: input.seoDescription || excerpt.slice(0, 300) || null,
      language: input.language || "zh-CN", categoryId: input.categoryId || null, authorId,
      access: access ? { create: access.upsert.create } : undefined,
      tags: input.tagIds?.length ? { create: [...new Set(input.tagIds)].map((tagId) => ({ tagId })) } : undefined,
      versions: { create: { title: input.title, content: input.content, excerpt, version: 1 } },
    }, include: postInclude,
  });
}

export async function updatePost(identifier: string, input: z.infer<typeof postPatchSchema>, actor?: Actor, db: Db = prisma) {
  const existing = await findPost(identifier, db);
  if (actor?.role === "editor" && existing.authorId !== actor.id) throw new ApiError(403, "只能编辑自己创建的文章");
  if (actor) {
    const lock = await db.postLock.findUnique({ where: { postId: existing.id } });
    if (lock && lock.userId !== actor.id && lock.expiresAt > new Date()) throw new ApiError(409, `${lock.userName} 正在编辑，保存前请刷新并合并更改`);
  }
  if (input.version !== undefined && input.version !== existing.version && !input.autosave) throw new ApiError(409, "文章已被其他会话修改，请刷新后合并更改");
  const status = input.status ?? existing.status;
  assertPublishPermission(status, actor);
  await validateRelations(input, db);
  const scheduledAt = input.scheduledAt === undefined ? existing.scheduledAt : toDate(input.scheduledAt);
  if (status === "scheduled" && (!scheduledAt || scheduledAt.getTime() <= Date.now())) throw new ApiError(400, "定时发布时间必须晚于当前时间");
  const nextContent = input.content ?? existing.content;
  const nextTitle = input.title ?? existing.title;
  const nextExcerpt = input.excerpt !== undefined ? input.excerpt.trim() || makeExcerpt(nextContent, await autoExcerptLength()) : existing.excerpt;
  const createVersion = !input.autosave;
  const nextVersion = createVersion ? existing.version + 1 : existing.version;
  const nextSlug = input.slug !== undefined ? slugify(input.slug) : existing.slug;
  const publishedAt = input.publishedAt === undefined
    ? (status === "published" && !existing.publishedAt ? new Date() : existing.publishedAt)
    : toDate(input.publishedAt);
  const visibility = input.visibility ?? existing.visibility;
  const existingAccess = await db.postAccess.findUnique({ where: { postId: existing.id }, select: { postId: true } });
  if (visibility === "password" && !input.accessPassword && !existingAccess) throw new ApiError(400, "请为密码文章设置访问密码");
  // 未设置过访问密码时不能再下发 delete：Prisma 对不存在的一对一关系做嵌套 delete 会抛 P2025。
  const access = input.accessPassword !== undefined
    ? await passwordData(visibility, input.accessPassword)
    : visibility !== "password" && existingAccess ? { delete: true } : undefined;
  const reviewStatus = input.reviewStatus || (status === "pending" ? "pending" : status === "published" ? "approved" : status === "draft" && existing.reviewStatus === "pending" ? "draft" : existing.reviewStatus);
  const post = await db.post.update({
    where: { id: existing.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      slug: nextSlug, content: nextContent, excerpt: nextExcerpt,
      ...(input.cover !== undefined ? { cover: input.cover || null } : {}),
      status, publishedAt, scheduledAt,
      ...(input.unpublishAt !== undefined ? { unpublishAt: toDate(input.unpublishAt) } : {}),
      visibility,
      ...(input.allowComments !== undefined ? { allowComments: input.allowComments } : {}),
      ...(input.allowLikes !== undefined ? { allowLikes: input.allowLikes } : {}),
      reviewStatus,
      ...(input.reviewNote !== undefined ? { reviewNote: input.reviewNote } : {}),
      ...(status === "pending" ? { submittedAt: new Date() } : {}),
      ...(status === "published" ? { reviewedAt: new Date(), reviewedById: actor?.id || existing.authorId } : {}),
      ...(input.copyright !== undefined ? { copyright: input.copyright } : {}),
      ...(input.license !== undefined ? { license: input.license } : {}),
      ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl || null } : {}),
      ...(input.seriesId !== undefined ? { seriesId: input.seriesId || null } : {}),
      ...(input.seriesOrder !== undefined ? { seriesOrder: input.seriesOrder } : {}),
      ...(input.translationKey !== undefined ? { translationKey: input.translationKey || null } : {}),
      ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
      readingTime: input.readingTime || readingTime(nextContent),
      ...(input.seoTitle !== undefined ? { seoTitle: input.seoTitle || null } : {}),
      ...(input.seoDescription !== undefined ? { seoDescription: input.seoDescription || nextExcerpt.slice(0, 300) || null } : {}),
      ...(input.language !== undefined ? { language: input.language } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId || null } : {}),
      ...(access !== undefined ? { access } : {}),
      version: nextVersion,
      ...(input.tagIds !== undefined ? { tags: { deleteMany: {}, create: [...new Set(input.tagIds)].map((tagId) => ({ tagId })) } } : {}),
      ...(createVersion ? { versions: { create: { title: nextTitle, content: nextContent, excerpt: nextExcerpt, version: nextVersion } } } : {}),
    }, include: postInclude,
  });
  if (nextSlug !== existing.slug) {
    if (db === prisma) {
      await prisma.$transaction([
        prisma.postRedirect.deleteMany({ where: { oldSlug: nextSlug } }),
        prisma.postRedirect.upsert({ where: { oldSlug: existing.slug }, create: { oldSlug: existing.slug, postId: post.id }, update: { postId: post.id, createdAt: new Date() } }),
      ]);
    } else {
      await db.postRedirect.deleteMany({ where: { oldSlug: nextSlug } });
      await db.postRedirect.upsert({ where: { oldSlug: existing.slug }, create: { oldSlug: existing.slug, postId: post.id }, update: { postId: post.id, createdAt: new Date() } });
    }
  }
  await syncTagCounts([...existing.tags.map((entry) => entry.tagId), ...(input.tagIds || [])], db);
  if (createVersion) await db.postVersion.deleteMany({ where: { postId: post.id, version: { lt: Math.max(1, nextVersion - 99) } } });
  return post;
}

export async function verifyPostPassword(postId: string, password: string) {
  const access = await prisma.postAccess.findUnique({ where: { postId } });
  return Boolean(access && await bcrypt.compare(password, access.passwordHash));
}

export async function resolvePostRedirect(slug: string) {
  return prisma.postRedirect.findUnique({ where: { oldSlug: slug }, include: { post: { select: { slug: true, status: true, deletedAt: true, publishedAt: true, unpublishAt: true, visibility: true } } } });
}
