import { NextResponse } from "next/server";
import { escapeXml, SITEMAP_TYPES, sitemapPageCount, siteUrl } from "@/lib/seo";
import { sitemapCounts } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET() {
  const counts = await sitemapCounts();
  const children = SITEMAP_TYPES.flatMap((type) => {
    const pages = sitemapPageCount(counts[type]);
    return Array.from({ length: pages }, (_, index) => siteUrl(`/sitemaps/${type}/${index + 1}.xml`));
  });
  const entries = [siteUrl("/sitemap.xml"), ...children]
    .map((url) => `<sitemap><loc>${escapeXml(url)}</loc></sitemap>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</sitemapindex>`;
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
