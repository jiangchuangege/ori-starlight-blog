import { NextResponse } from "next/server";
import { escapeXml, SITEMAP_TYPES, sitemapPageCount, type SitemapType } from "@/lib/seo";
import { sitemapCount, sitemapEntries } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ type: string; page: string }> };

export async function GET(_request: Request, { params }: Props) {
  const { type, page: rawPage } = await params;
  if (!(SITEMAP_TYPES as readonly string[]).includes(type) || !/^\d+(?:\.xml)?$/.test(rawPage)) return new NextResponse("Not found", { status: 404 });
  const page = Number(rawPage.replace(/\.xml$/, ""));
  if (!Number.isSafeInteger(page) || page < 1) return new NextResponse("Not found", { status: 404 });
  const sitemapType = type as SitemapType;
  const total = await sitemapCount(sitemapType);
  if (page > sitemapPageCount(total)) return new NextResponse("Not found", { status: 404 });
  const entries = await sitemapEntries(sitemapType, page);
  const urls = entries.map((entry) => `<url><loc>${escapeXml(entry.url)}</loc><lastmod>${entry.lastModified.toISOString()}</lastmod></url>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`;
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
