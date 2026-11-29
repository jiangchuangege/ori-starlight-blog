import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { runDuePostTasks } from "@/lib/scheduler";
import { getSession } from "@/lib/auth";

function visibleNow(): Prisma.PostWhereInput {
  return {
    status: "published",
    deletedAt: null,
    publishedAt: { lte: new Date() },
    AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }] }],
  };
}
const publicVisibility = { in: ["public", "password"] };

async function discoveryVisibility() {
  const user = await getSession();
  return user ? { in: ["public", "password", "login"] } : publicVisibility;
}

export async function getPosts(options: { page?: number; pageSize?: number; q?: string; tag?: string; category?: string; sort?: string; authorId?: string; seriesId?: string; language?: string } = {}) {
  await runDuePostTasks();
  const page = Math.max(1, options.page || 1);
  const pageSize = Math.min(24, Math.max(1, options.pageSize || 9));
  const where: Prisma.PostWhereInput = {
    ...visibleNow(),
    visibility: await discoveryVisibility(),
    AND: [
      ...(visibleNow().AND as Prisma.PostWhereInput[]),
      ...(options.q ? [{ OR: [{ title: { contains: options.q } }, { excerpt: { contains: options.q } }, { content: { contains: options.q } }] }] : []),
    ],
    ...(options.tag ? { tags: { some: { tag: { slug: options.tag } } } } : {}),
    ...(options.category ? { category: { slug: options.category } } : {}),
    ...(options.authorId ? { authorId: options.authorId } : {}),
    ...(options.seriesId ? { seriesId: options.seriesId } : {}),
    ...(options.language ? { language: options.language } : {}),
  };
  const orderBy: Prisma.PostOrderByWithRelationInput[] = options.sort === "popular" ? [{ views: "desc" }, { publishedAt: "desc" }] : options.sort === "oldest" ? [{ publishedAt: "asc" }] : [{ pinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }];
  const [items, total] = await Promise.all([
    prisma.post.findMany({ where, omit: { content: true }, include: { category: true, series: true, tags: { include: { tag: true } }, author: { select: { id: true, username: true, avatar: true } }, _count: { select: { comments: true, favorites: true } } }, orderBy, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.post.count({ where }),
  ]);
  return { items: items.map((post) => post.visibility === "password" ? { ...post, content: "" } : post), pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
}

export async function getPost(slug: string) {
  await runDuePostTasks();
  const post = await prisma.post.findFirst({ where: { ...visibleNow(), slug, visibility: { not: "private" } }, include: { category: true, series: true, tags: { include: { tag: true } }, author: { select: { id: true, username: true, avatar: true, bio: true, socialLinks: true } }, attachments: { orderBy: { createdAt: "desc" } }, galleries: { orderBy: { sort: "asc" } }, _count: { select: { comments: true, favorites: true } } } });
  return post;
}

export async function getAdjacentPosts(publishedAt: Date | null, id: string) {
  const date = publishedAt || new Date(0);
  const base: Prisma.PostWhereInput = { ...visibleNow(), visibility: "public", id: { not: id } };
  const [previous, next] = await Promise.all([
    prisma.post.findFirst({ where: { ...base, publishedAt: { lt: date } }, orderBy: { publishedAt: "desc" }, select: { title: true, slug: true } }),
    prisma.post.findFirst({ where: { ...base, publishedAt: { gt: date } }, orderBy: { publishedAt: "asc" }, select: { title: true, slug: true } }),
  ]);
  return { previous, next };
}

export async function getRelatedPosts(post: { id: string; categoryId: string | null; tags: Array<{ tagId: string }> }, take = 4) {
  const tagIds = post.tags.map((item) => item.tagId);
  const items = await prisma.post.findMany({
    where: { ...visibleNow(), visibility: "public", id: { not: post.id }, OR: [...(post.categoryId ? [{ categoryId: post.categoryId }] : []), ...(tagIds.length ? [{ tags: { some: { tagId: { in: tagIds } } } }] : [])] },
    omit: { content: true },
    include: { category: true, tags: { include: { tag: true } }, _count: { select: { comments: true } } },
    orderBy: [{ views: "desc" }, { publishedAt: "desc" }], take: 12,
  });
  return items.map((item) => {
    const sharedTags = item.tags.filter((entry) => tagIds.includes(entry.tagId)).length;
    const sameCategory = item.categoryId === post.categoryId;
    return { ...item, reason: sharedTags ? `包含 ${sharedTags} 个相同标签` : sameCategory ? "来自相同分类" : "热门阅读", score: sharedTags * 3 + (sameCategory ? 2 : 0) + Math.min(1, item.views / 1000) };
  }).sort((a, b) => b.score - a.score).slice(0, take);
}

export async function getTaxonomy() {
  const visible: Prisma.PostWhereInput = { ...visibleNow(), visibility: await discoveryVisibility() };
  const [tags, categories] = await Promise.all([
    prisma.tag.findMany({ include: { _count: { select: { posts: { where: { post: visible } } } } }, orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    prisma.category.findMany({ include: { _count: { select: { posts: { where: visible } } } }, orderBy: [{ parentId: "asc" }, { sort: "asc" }] }),
  ]);
  return {
    tags: tags.map(({ _count, ...tag }) => ({ ...tag, count: _count.posts })).sort((a, b) => b.count - a.count),
    categories,
  };
}

export async function getArchive() {
  await runDuePostTasks();
  return prisma.post.findMany({ where: { ...visibleNow(), visibility: await discoveryVisibility() }, select: { id: true, title: true, slug: true, publishedAt: true, createdAt: true, visibility: true, category: { select: { name: true } } }, orderBy: { publishedAt: "desc" } });
}

const CALENDAR_TZ = "Asia/Shanghai";

/** 按 Asia/Shanghai 时区返回指定月份（month 为 1-12）每天的可见文章，用于日历视图。 */
export async function getCalendarPosts(year: number, month: number) {
  await runDuePostTasks();
  // 取当月前后各放宽一天，再按目标时区精确过滤，避免时区边界漏算
  const start = new Date(Date.UTC(year, month - 1, 1) - 86_400_000);
  const end = new Date(Date.UTC(year, month, 1) + 86_400_000);
  const posts = await prisma.post.findMany({
    where: { ...visibleNow(), visibility: await discoveryVisibility(), publishedAt: { gte: start, lt: end } },
    select: { id: true, title: true, slug: true, publishedAt: true, createdAt: true },
    orderBy: { publishedAt: "asc" },
  });
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: CALENDAR_TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  const byDay = new Map<number, Array<{ id: string; title: string; slug: string }>>();
  for (const post of posts) {
    const date = (post.publishedAt || post.createdAt) as Date;
    const parts = fmt.formatToParts(date);
    const y = Number(parts.find((p) => p.type === "year")?.value);
    const m = Number(parts.find((p) => p.type === "month")?.value);
    const day = Number(parts.find((p) => p.type === "day")?.value);
    if (y !== year || m !== month) continue;
    const list = byDay.get(day) || [];
    list.push({ id: post.id, title: post.title, slug: post.slug });
    byDay.set(day, list);
  }
  return byDay;
}

export async function getSeries(slug: string, page = 1, pageSize = 12) {
  await runDuePostTasks();
  const series = await prisma.series.findFirst({ where: { slug, deletedAt: null } });
  if (!series) return null;
  const where: Prisma.PostWhereInput = { ...visibleNow(), visibility: await discoveryVisibility(), seriesId: series.id };
  const [posts, total] = await Promise.all([
    prisma.post.findMany({ where, omit: { content: true }, include: { category: true, tags: { include: { tag: true } }, author: { select: { id: true, username: true, avatar: true } }, _count: { select: { comments: true } } }, orderBy: [{ seriesOrder: "asc" }, { publishedAt: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.post.count({ where }),
  ]);
  return { series, posts: posts.map((post) => post.visibility === "password" ? { ...post, content: "" } : post), pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
}

export async function getAuthor(idOrName: string, page = 1, pageSize = 12) {
  await runDuePostTasks();
  const author = await prisma.user.findFirst({ where: { OR: [{ id: idOrName }, { username: idOrName }], deletedAt: null, status: "active" }, select: { id: true, username: true, avatar: true, bio: true, socialLinks: true, createdAt: true } });
  if (!author) return null;
  const where: Prisma.PostWhereInput = { ...visibleNow(), visibility: await discoveryVisibility(), authorId: author.id };
  const [posts, total] = await Promise.all([
    prisma.post.findMany({ where, omit: { content: true }, include: { category: true, tags: { include: { tag: true } }, author: { select: { id: true, username: true, avatar: true } }, _count: { select: { comments: true } } }, orderBy: { publishedAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.post.count({ where }),
  ]);
  return { author, posts: posts.map((post) => post.visibility === "password" ? { ...post, content: "" } : post), pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) } };
}

export async function getPublicSettings() {
  const settings = await prisma.setting.findMany({ where: { isPublic: true } });
  return Object.fromEntries(settings.map((setting) => [setting.key, setting.value])) as Record<string, string>;
}
