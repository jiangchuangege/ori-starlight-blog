import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Camera, Code2, FileText, Flag, Heart, History, Music2, Sparkles, type LucideIcon } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { formatDate } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "时间长河", description: "沿着时间长河，回望星屿的里程碑与每一篇公开发布的故事。", alternates: { canonical: "/timeline" } };

type Entry = { id: string; title: string; description: string; date: string; type: string; icon: string; color: string; href?: string };
const icons: Record<string, LucideIcon> = { code: Code2, camera: Camera, music: Music2, heart: Heart, flag: Flag, post: FileText, article: FileText, sparkles: Sparkles };
const typeNames: Record<string, string> = { life: "生活片段", milestone: "岛屿里程碑", site: "站点动态", project: "创造时刻", post: "文章发布", article: "文章发布" };
const yearOf = (date: string) => new Intl.DateTimeFormat("zh-CN", { year: "numeric", timeZone: "Asia/Shanghai" }).format(new Date(date));

export default async function TimelinePage() {
  const now = new Date();
  const [events, posts] = await Promise.all([
    prisma.timelineEvent.findMany({ orderBy: [{ date: "desc" }, { sort: "desc" }] }),
    prisma.post.findMany({ where: { status: "published", deletedAt: null, visibility: "public", publishedAt: { lte: now }, AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }] }, select: { id: true, title: true, slug: true, excerpt: true, publishedAt: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
  ]);
  const entries: Entry[] = [
    ...events.map((event) => ({ id: `event-${event.id}`, title: event.title, description: event.description, date: event.date.toISOString(), type: event.type, icon: event.icon, color: /^#[0-9a-f]{6}$/i.test(event.color) ? event.color : "#8b5cf6" })),
    ...posts.map((post) => ({ id: `post-${post.id}`, title: post.title, description: post.excerpt, date: (post.publishedAt || post.createdAt).toISOString(), type: "post", icon: "post", color: "#67e8f9", href: `/posts/${post.slug}` })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const years = entries.reduce<Map<string, Entry[]>>((groups, entry) => {
    const year = yearOf(entry.date);
    groups.set(year, [...(groups.get(year) || []), entry]);
    return groups;
  }, new Map());

  return <>
    <PageHero eyebrow="The river of time" title="时间长河" description="岛屿的每一次改变、每一篇新故事，都在时间里留下坐标。向下走，也慢慢回望。"><div className="mt-6 flex flex-wrap gap-4 text-xs text-white/40"><span className="flex items-center gap-1.5"><History size={14} />{events.length} 个岛屿事件</span><span className="flex items-center gap-1.5"><BookOpen size={14} />{posts.length} 篇已发布文章</span></div></PageHero>
    <div className="section-shell max-w-5xl">
      {entries.length ? <div className="space-y-12">{[...years.entries()].map(([year, yearEntries]) => <section key={year} aria-labelledby={`timeline-${year}`}><div className="mb-7 flex items-center gap-4"><h2 id={`timeline-${year}`} className="font-display text-4xl text-white/85">{year}</h2><span className="h-px flex-1 bg-gradient-to-r from-violet-300/25 to-transparent" /><span className="text-[10px] text-white/25">{yearEntries.length} 枚时间坐标</span></div><ol className="relative ml-3 space-y-7 border-l border-white/10 pl-7 md:ml-6 md:pl-10">{yearEntries.map((entry) => {
        const Icon = icons[entry.icon] || (entry.href ? FileText : Sparkles);
        const body = <><div className="flex flex-wrap items-center gap-2"><span className="badge !py-1" style={{ color: entry.color }}>{typeNames[entry.type] || entry.type}</span><time className="text-[10px] text-white/25" dateTime={entry.date}>{formatDate(entry.date)}</time></div><h3 className="mt-3 font-display text-lg text-white/85 transition group-hover:text-violet-200">{entry.title}</h3>{entry.description && <p className="mt-2 line-clamp-3 text-xs leading-6 text-white/45">{entry.description}</p>}{entry.href && <span className="mt-3 inline-flex items-center gap-1 text-[11px] text-cyan-200/60">阅读这篇故事<span aria-hidden="true">→</span></span>}</>;
        return <li key={entry.id} className="relative"><span className="absolute -left-[39px] top-5 grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-[#15182f] md:-left-[51px]" style={{ color: entry.color }}><Icon size={12} aria-hidden="true" /></span>{entry.href ? <Link href={entry.href} className="glass-panel group block rounded-[22px] p-5 transition hover:-translate-y-0.5 hover:border-white/20 md:p-6">{body}</Link> : <article className="glass-panel group rounded-[22px] p-5 md:p-6">{body}</article>}</li>;
      })}</ol></section>)}</div> : <EmptyState icon={History} title="时间长河等待第一朵浪花" description="还没有公开的时间线事件或文章。下一次更新时，这里会多一枚闪亮的坐标。" action={{ href: "/subscribe", label: "订阅站点更新" }} />}
    </div>
  </>;
}
