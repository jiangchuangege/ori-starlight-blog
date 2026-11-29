import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { escapeXml, linkHeader, paginationLinks, positivePage, publicPostWhere, siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;

export async function GET(request: NextRequest) {
  const page = positivePage(request.nextUrl.searchParams.get("page"));
  const where = publicPostWhere() as Prisma.PostWhereInput;
  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.post.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const links = paginationLinks("/rss.xml", page, totalPages);
  const items = posts.map((post) => {
    const url = siteUrl(`/posts/${encodeURIComponent(post.slug)}`);
    return `<item><title>${escapeXml(post.title)}</title><link>${escapeXml(url)}</link><guid isPermaLink="true">${escapeXml(url)}</guid><description>${escapeXml(post.excerpt)}</description><pubDate>${escapeXml((post.publishedAt || post.createdAt).toUTCString())}</pubDate></item>`;
  }).join("");
  const feedLinks = links.map(({ rel, url }) => `<atom:link href="${escapeXml(url)}" rel="${rel}" type="application/rss+xml" />`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>星屿日志</title><link>${escapeXml(siteUrl())}</link><description>在代码与幻想之间，收藏微小星光。</description><language>zh-CN</language><lastBuildDate>${new Date().toUTCString()}</lastBuildDate>${feedLinks}${items}</channel></rss>`;
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "no-store",
      "Link": linkHeader("/rss.xml", page, totalPages),
    },
  });
}
