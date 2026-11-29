import type { Metadata } from "next";
import Link from "next/link";
import { Hash } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { getTaxonomy } from "@/server/public-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "标签星图", description: "沿着标签发现星屿日志中的文章。" };

export default async function TagsPage() {
  const { tags, categories } = await getTaxonomy();
  const max = Math.max(1, ...tags.map((tag) => tag.count));
  return <><PageHero eyebrow="Constellations" title="标签星图" description="每一个标签都是一颗星。沿着它们，找到彼此关联的想法。" /><div className="section-shell grid gap-8 lg:grid-cols-[1fr_300px]"><section className="glass-panel flex min-h-72 flex-wrap content-center items-center justify-center gap-4 rounded-[28px] p-8">{tags.map((tag, index) => <Link key={tag.id} href={`/tags/${tag.slug}`} className="group flex items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-4 py-2 transition hover:-translate-y-1 hover:border-violet-300/30 hover:bg-violet-400/10" style={{ fontSize: `${12 + (tag.count / max) * 9}px` }}><Hash size={14 + (tag.count / max) * 5} className={index % 3 === 0 ? "text-cyan-300" : index % 3 === 1 ? "text-violet-300" : "text-rose-300"} /><span>{tag.name}</span><sup className="text-[9px] opacity-35">{tag.count}</sup></Link>)}{!tags.length && <p className="text-sm opacity-45">标签正在等待第一篇文章。</p>}</section><aside className="glass-panel rounded-[28px] p-6"><h2 className="font-display text-lg">分类导航</h2><div className="mt-5 space-y-2">{categories.map((category) => <Link key={category.id} href={`/categories/${category.slug}`} className="flex items-center justify-between rounded-xl px-3 py-3 text-xs transition hover:bg-white/5"><span style={{ paddingLeft: category.parentId ? 14 : 0 }}>{category.parentId ? "└ " : ""}{category.name}</span><span className="opacity-35">{category._count.posts}</span></Link>)}</div></aside></div></>;
}
