import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHero } from "@/components/page-hero";
import { asset } from "@/components/assets";
import { getSession } from "@/lib/auth";
import { runDuePostTasks } from "@/lib/scheduler";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "系列专题", description: "按系列与专题连续阅读文章。" };

export default async function SeriesPage() {
  const [, user] = await Promise.all([runDuePostTasks(), getSession()]);
  const now = new Date();
  const items = await prisma.series.findMany({
    where: { deletedAt: null },
    include: { _count: { select: { posts: { where: {
      status: "published",
      deletedAt: null,
      visibility: user ? { in: ["public", "password", "login"] } : { in: ["public", "password"] },
      publishedAt: { lte: now },
      AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }],
    } } } } },
    orderBy: [{ sort: "asc" }, { createdAt: "desc" }],
  });
  return <main className="section-shell pb-24"><PageHero eyebrow="SERIES & COLLECTIONS" title="系列专题" description="把零散灵感串成连续故事，沿着主题循序阅读。" />
    {items.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map((series) => <Link key={series.id} href={`/series/${series.slug}`} className="glass-panel group overflow-hidden rounded-[24px] transition hover:-translate-y-1 hover:border-violet-300/30"><div className="relative aspect-[16/8] overflow-hidden">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={asset(series.cover || "/images/poster.jpg")} alt={`${series.title} 封面`} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-[#10132b]/80 to-transparent" /></div><div className="p-6"><div className="flex items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold group-hover:text-violet-300">{series.title}</h2><span className="shrink-0 rounded-full bg-violet-400/10 px-2.5 py-1 text-[10px] text-violet-200">{series._count.posts} 篇</span></div><p className="mt-3 line-clamp-3 text-xs leading-6 text-white/50">{series.description || "这个系列还没有简介，先从这里开始探索。"}</p></div></Link>)}</div> : <div className="glass-panel rounded-3xl p-12 text-center text-sm text-white/45">暂无系列专题，管理员可在后台创建。</div>}
  </main>;
}
