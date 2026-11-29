import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { SearchExperience } from "@/components/search-experience";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "站内搜索", description: "搜索星屿日志的文章、灵感与故事。", robots: { index: false, follow: true } };
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ q }, hot] = await Promise.all([searchParams, prisma.searchQuery.findMany({ orderBy: [{ count: "desc" }, { updatedAt: "desc" }], take: 8 })]);
  return <><PageHero eyebrow="Find a little starlight" title="你想寻找什么？" description="搜索标题、摘要与正文。支持实时建议、历史记录和关键词高亮。" /><SearchExperience initialQuery={(q || "").slice(0, 100)} hotWords={hot.map((item) => item.keyword)} /></>;
}
