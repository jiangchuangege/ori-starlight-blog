import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { publicPostWhere, SITEMAP_PAGE_SIZE, SITEMAP_TYPES, siteUrl, type SitemapType } from "./seo";

function postWhere(): Prisma.PostWhereInput {
  return publicPostWhere() as Prisma.PostWhereInput;
}

function authorWhere(): Prisma.UserWhereInput {
  return { status: "active", deletedAt: null, posts: { some: postWhere() } };
}

function tagWhere(): Prisma.TagWhereInput {
  return { posts: { some: { post: postWhere() } } };
}

function categoryWhere(): Prisma.CategoryWhereInput {
  return { posts: { some: postWhere() } };
}

export async function sitemapCount(type: SitemapType): Promise<number> {
  if (type === "posts") return prisma.post.count({ where: postWhere() });
  if (type === "tags") return prisma.tag.count({ where: tagWhere() });
  if (type === "categories") return prisma.category.count({ where: categoryWhere() });
  return prisma.user.count({ where: authorWhere() });
}

export async function sitemapCounts(): Promise<Record<SitemapType, number>> {
  const counts = await Promise.all(SITEMAP_TYPES.map(sitemapCount));
  return Object.fromEntries(SITEMAP_TYPES.map((type, index) => [type, counts[index]])) as Record<SitemapType, number>;
}

export async function sitemapEntries(type: SitemapType, page: number): Promise<{ url: string; lastModified: Date }[]> {
  const skip = (page - 1) * SITEMAP_PAGE_SIZE;
  if (type === "posts") {
    const posts = await prisma.post.findMany({ where: postWhere(), select: { slug: true, updatedAt: true }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip, take: SITEMAP_PAGE_SIZE });
    return posts.map((post) => ({ url: siteUrl(`/posts/${encodeURIComponent(post.slug)}`), lastModified: post.updatedAt }));
  }
  if (type === "tags") {
    const tags = await prisma.tag.findMany({ where: tagWhere(), select: { slug: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SITEMAP_PAGE_SIZE });
    return tags.map((tag) => ({ url: siteUrl(`/tags/${encodeURIComponent(tag.slug)}`), lastModified: tag.createdAt }));
  }
  if (type === "categories") {
    const categories = await prisma.category.findMany({ where: categoryWhere(), select: { slug: true, createdAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: SITEMAP_PAGE_SIZE });
    return categories.map((category) => ({ url: siteUrl(`/categories/${encodeURIComponent(category.slug)}`), lastModified: category.createdAt }));
  }
  const authors = await prisma.user.findMany({ where: authorWhere(), select: { id: true, updatedAt: true }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip, take: SITEMAP_PAGE_SIZE });
  return authors.map((author) => ({ url: siteUrl(`/authors/${encodeURIComponent(author.id)}`), lastModified: author.updatedAt }));
}
