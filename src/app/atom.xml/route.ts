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
  const updated = posts[0]?.updatedAt || new Date();
  const links = paginationLinks("/atom.xml", page, totalPages)
    .map(({ rel, url }) => `<link href="${escapeXml(url)}" rel="${rel}" />`).join("");
  const entries = posts.map((post) => {
    const url = siteUrl(`/posts/${encodeURIComponent(post.slug)}`);
    return `<entry><title>${escapeXml(post.title)}</title><id>${escapeXml(url)}</id><link href="${escapeXml(url)}" /><updated>${post.updatedAt.toISOString()}</updated><published>${(post.publishedAt || post.createdAt).toISOString()}</published><summary>${escapeXml(post.excerpt)}</summary></entry>`;
  }).join("");
  const xml = `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>星屿日志</title><id>${escapeXml(siteUrl("/"))}</id>${links}<updated>${updated.toISOString()}</updated>${entries}</feed>`;
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/atom+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "Link": linkHeader("/atom.xml", page, totalPages),
    },
  });
}
