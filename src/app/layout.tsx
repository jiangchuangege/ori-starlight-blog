import type { Metadata, Viewport } from "next";
import "./globals.css";
import { MusicProvider } from "@/components/music-provider";
import { SiteChrome } from "@/components/site-chrome";
import { ThemeProvider } from "@/components/theme-provider";
import { prisma } from "@/lib/db";
import { getPublicSettings } from "@/lib/settings";
import { asset } from "@/components/assets";

// Content lives in an external database that is unreachable from the build sandbox,
// so every route renders at request time instead of being prerendered.
export const dynamic = "force-dynamic";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export async function generateMetadata(): Promise<Metadata> {
  let settings: Record<string, string> = {};
  try {
    const rows = await prisma.setting.findMany({ where: { isPublic: true }, select: { key: true, value: true } });
    settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
  } catch { /* Static metadata remains available before the first database setup. */ }
  const siteName = settings.siteName || "星屿日志";
  const tagline = settings.tagline || "在代码与幻想之间";
  const description = settings.seoDescription || "一座收藏代码、文字、音乐与幻想的二次元个人岛屿。记录技术、生活和所有值得被记住的微小星光。";
  return {
    metadataBase: new URL(siteUrl),
    title: { default: `${siteName} · ${tagline}`, template: `%s · ${siteName}` },
    description,
    keywords: ["二次元博客", "技术博客", "Ori", siteName, "Web 开发", "个人博客"],
    authors: [{ name: settings.authorName || "星屿岛主" }], creator: settings.authorName || "星屿岛主", applicationName: siteName,
    alternates: { canonical: "/", types: { "application/rss+xml": "/rss.xml" } },
    openGraph: { type: "website", locale: "zh_CN", siteName, title: `${siteName} · ${tagline}`, description, images: [{ url: asset(settings.backgroundPoster || "/images/poster.jpg"), alt: `${siteName} 背景` }] },
    twitter: { card: "summary_large_image", title: siteName, description, images: [asset(settings.backgroundPoster || "/images/poster.jpg")] },
    robots: { index: settings.maintenanceMode !== "true", follow: true },
    manifest: "/manifest.webmanifest",
    icons: { icon: asset(settings.favicon || "/icons/icon.svg"), apple: asset(settings.logo || "/icons/icon.svg") },
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 5, themeColor: "#0d1027" };

const themeScript = `(function(){try{var t=localStorage.getItem('ori-theme');var d=t==='light'?false:t==='system'?matchMedia('(prefers-color-scheme: dark)').matches:true;document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.classList.toggle('dark',d)}catch(e){document.documentElement.dataset.theme='dark';document.documentElement.classList.add('dark')}})()`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let initialSources: { video?: string; poster?: string; mobilePoster?: string } = {};
  try {
    const settings = await getPublicSettings();
    initialSources = { video: settings.backgroundVideo, poster: settings.backgroundPoster, mobilePoster: settings.mobilePoster };
  } catch { /* 首屏回退到组件默认值 */ }
  return <html lang="zh-CN" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Blog", name: "星屿日志", url: siteUrl, description: "在代码与幻想之间", inLanguage: "zh-CN" }) }} /></head>
    <body><ThemeProvider><MusicProvider><SiteChrome initialSources={initialSources}>{children}</SiteChrome></MusicProvider></ThemeProvider></body>
  </html>;
}
