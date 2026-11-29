import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

const staticPages = [
  "", "/archive", "/tags", "/music", "/about", "/gallery", "/timeline", "/projects",
  "/library", "/links", "/guestbook", "/recommend", "/stats", "/subscribe",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return staticPages.map((path) => ({
    url: siteUrl(path),
    lastModified: now,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.7,
  }));
}
