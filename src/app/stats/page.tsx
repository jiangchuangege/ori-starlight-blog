import type { Metadata } from "next";
import Link from "next/link";
import { Activity, BarChart3, CalendarDays, Disc3, Eye, FileText, MessageCircle, Music2, TrendingUp, type LucideIcon } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { formatDate } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "星屿观测站", description: "查看星屿日志的公开内容数据、近七日访问趋势与热门内容排行。", alternates: { canonical: "/stats" }, robots: { index: false, follow: true } };

type RankItem = { id: string; title: string; value: number; href?: string; meta?: string };
const number = new Intl.NumberFormat("zh-CN");
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function Ranking({ title, icon: Icon, items, unit }: { title: string; icon: LucideIcon; items: RankItem[]; unit: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return <section className="glass-panel rounded-[26px] p-6 md:p-7" aria-label={title}><div className="mb-6 flex items-center gap-2"><Icon size={18} className="text-violet-200" /><h2 className="font-display text-lg">{title}</h2><span className="ml-auto text-[9px] uppercase tracking-widest text-white/20">Top {Math.min(8, items.length)}</span></div>{items.length ? <ol className="space-y-5">{items.map((item, index) => <li key={item.id}><div className="flex items-center gap-3"><span className={`w-5 shrink-0 font-display text-sm ${index < 3 ? "text-amber-200" : "text-white/20"}`}>{String(index + 1).padStart(2, "0")}</span><div className="min-w-0 flex-1">{item.href ? <Link href={item.href} className="block truncate text-xs text-white/70 transition hover:text-cyan-200">{item.title}</Link> : <p className="truncate text-xs text-white/70">{item.title}</p>}{item.meta && <p className="mt-1 truncate text-[9px] text-white/25">{item.meta}</p>}</div><span className="shrink-0 text-[10px] text-white/35">{number.format(item.value)} {unit}</span></div><div className="ml-8 mt-2 h-1 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-gradient-to-r from-violet-400/60 to-cyan-300/60" style={{ width: `${Math.max(item.value > 0 ? 4 : 0, item.value / max * 100)}%` }} /></div></li>)}</ol> : <div className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-xs text-white/30">还没有足够的数据形成排行。</div>}</section>;
}

export default async function StatsPage() {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const publicPostWhere = {
    status: "published",
    deletedAt: null,
    visibility: { in: ["public", "password"] },
    publishedAt: { lte: now },
    AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }],
  };

  const [posts, commentTotal, musicTotal, visitTotal, recentVisits, music, settings] = await Promise.all([
    prisma.post.findMany({ where: publicPostWhere, select: { id: true, title: true, slug: true, views: true, _count: { select: { comments: { where: { status: "approved", deletedAt: null } } } } } }),
    prisma.comment.count({ where: { status: "approved", deletedAt: null, post: publicPostWhere } }),
    prisma.music.count({ where: { enabled: true, deletedAt: null } }),
    prisma.visitEvent.count(),
    prisma.visitEvent.findMany({ where: { createdAt: { gte: start } }, select: { createdAt: true } }),
    prisma.music.findMany({ where: { enabled: true, deletedAt: null }, select: { id: true, name: true, artist: true, playCount: true }, orderBy: [{ playCount: "desc" }, { sort: "asc" }], take: 8 }),
    prisma.setting.findMany({ where: { isPublic: true, key: { in: ["siteLaunchDate", "siteStartedAt", "siteVersion"] } } }),
  ]);

  const dayMap = new Map<string, number>();
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + offset);
    dayMap.set(dayKey(date), 0);
  }
  recentVisits.forEach((visit) => {
    const key = dayKey(visit.createdAt);
    if (dayMap.has(key)) dayMap.set(key, (dayMap.get(key) || 0) + 1);
  });
  const days = [...dayMap.entries()].map(([key, value]) => {
    const date = new Date(`${key}T00:00:00`);
    return { key, value, label: `${date.getMonth() + 1}/${date.getDate()}`, weekday: key === dayKey(now) ? "今天" : `周${"日一二三四五六"[date.getDay()]}`, fullDate: formatDate(date) };
  });
  const maxVisits = Math.max(1, ...days.map((day) => day.value));
  const popularPosts: RankItem[] = [...posts].sort((a, b) => b.views - a.views).slice(0, 8).map((post) => ({ id: post.id, title: post.title, value: post.views, href: `/posts/${post.slug}` }));
  const discussedPosts: RankItem[] = [...posts].sort((a, b) => b._count.comments - a._count.comments).slice(0, 8).map((post) => ({ id: post.id, title: post.title, value: post._count.comments, href: `/posts/${post.slug}` }));
  const topMusic: RankItem[] = music.map((item) => ({ id: item.id, title: item.name, value: item.playCount, meta: item.artist }));
  const settingMap = Object.fromEntries(settings.map((item) => [item.key, item.value]));
  const configuredLaunch = new Date(settingMap.siteLaunchDate || settingMap.siteStartedAt || "2026-01-01T00:00:00+08:00");
  const launch = Number.isNaN(configuredLaunch.getTime()) || configuredLaunch > now ? new Date("2026-01-01T00:00:00+08:00") : configuredLaunch;
  const runningDays = Math.max(1, Math.floor((now.getTime() - launch.getTime()) / 86_400_000) + 1);
  const configuredVersion = settingMap.siteVersion || "1.0.0";
  const version = configuredVersion.startsWith("v") ? configuredVersion : `v${configuredVersion}`;
  const overview = [
    { label: "公开文章", value: posts.length, icon: FileText, color: "text-violet-200 bg-violet-400/10" },
    { label: "公开评论", value: commentTotal, icon: MessageCircle, color: "text-cyan-200 bg-cyan-400/10" },
    { label: "电台音乐", value: musicTotal, icon: Music2, color: "text-rose-200 bg-rose-400/10" },
    { label: "累计访问", value: visitTotal, icon: Activity, color: "text-emerald-200 bg-emerald-400/10" },
  ];

  return <>
    <PageHero eyebrow="Island observatory" title="星屿观测站" description="用公开、克制的数据观察这座小岛。数字不是目标，它们只是每一次阅读、回应与聆听留下的微光。"><div className="mt-6 flex flex-wrap gap-4 text-xs text-white/40"><span className="flex items-center gap-1.5"><CalendarDays size={14} />星屿已运行 {runningDays} 天</span><span className="badge">当前版本 {version}</span></div></PageHero>
    <div className="section-shell space-y-8">
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="站点数据总览">{overview.map((item) => <article key={item.label} className="glass-panel rounded-[24px] p-5 md:p-6"><span className={`grid h-10 w-10 place-items-center rounded-xl ${item.color}`}><item.icon size={18} /></span><p className="mt-5 font-display text-3xl text-white/90 md:text-4xl">{number.format(item.value)}</p><h2 className="mt-2 text-[11px] text-white/35">{item.label}</h2></article>)}</section>

      <section className="glass-panel rounded-[28px] p-6 md:p-8" aria-labelledby="visit-trend"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow !mb-1">Last seven days</p><h2 id="visit-trend" className="font-display text-xl">近 7 日访问</h2></div><span className="badge"><TrendingUp size={12} className="mr-1.5" />区间共 {number.format(days.reduce((sum, day) => sum + day.value, 0))} 次</span></div><div className="mt-8 grid grid-cols-7 gap-2 sm:gap-4" role="img" aria-label={`近七日访问柱状图：${days.map((day) => `${day.fullDate} ${day.value} 次`).join("；")}`}>{days.map((day) => <div key={day.key} className="flex min-w-0 flex-col items-center"><span className="mb-2 text-[10px] text-white/40">{day.value}</span><div className="flex h-36 w-full max-w-10 items-end overflow-hidden rounded-t-lg bg-white/[.025] sm:h-44"><div className="w-full rounded-t-lg bg-gradient-to-t from-violet-500/45 to-cyan-300/70 transition hover:from-violet-400 hover:to-cyan-200" style={{ height: `${Math.max(day.value > 0 ? 4 : 1, day.value / maxVisits * 100)}%` }} title={`${day.fullDate}：${day.value} 次访问`} /></div><span className="mt-3 text-[9px] text-white/35 sm:text-[10px]">{day.label}</span><span className="mt-1 text-[8px] text-white/20 sm:text-[9px]">{day.weekday}</span></div>)}</div><p className="mt-6 text-[10px] leading-5 text-white/25">按 VisitEvent 的创建时间在 JavaScript 中逐日聚合；统计的是访问事件次数，不代表独立访客人数。</p></section>

      {posts.length || music.length ? <div className="grid gap-6 xl:grid-cols-3"><Ranking title="文章阅读排行" icon={Eye} items={popularPosts} unit="次" /><Ranking title="文章评论排行" icon={MessageCircle} items={discussedPosts} unit="条" /><Ranking title="电台播放排行" icon={Disc3} items={topMusic} unit="次" /></div> : <EmptyState icon={BarChart3} title="排行榜正在等待数据" description="公开文章与音乐出现后，这里会根据阅读、评论和播放次数生成排行。" action={{ href: "/archive", label: "前往文章归档" }} />}
      <footer className="flex flex-col gap-2 text-[10px] leading-5 text-white/25 sm:flex-row sm:justify-between"><p>站点启程：{formatDate(launch)} · 当前版本 {version}</p><p>数据快照：{formatDate(now, true)}</p></footer>
    </div>
  </>;
}
