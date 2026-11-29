import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { getCalendarPosts } from "@/server/public-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "写作日历", description: "按月查看星屿的每一篇公开故事，哪一天落笔、哪一天发布，一目了然。", alternates: { canonical: "/calendar" } };

const TZ = "Asia/Shanghai";
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const MONTH_NAMES = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

function currentMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(new Date());
  return { year: Number(parts.find((p) => p.type === "year")?.value), month: Number(parts.find((p) => p.type === "month")?.value) };
}

function parseMonth(value?: string): { year: number; month: number } {
  const fallback = currentMonth();
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return fallback;
  const [y, m] = value.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return fallback;
  return { year: y, month: m };
}

function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

type Props = { searchParams: Promise<{ month?: string }> };

export default async function CalendarPage({ searchParams }: Props) {
  const query = await searchParams;
  const { year, month } = parseMonth(query.month);
  const byDay = await getCalendarPosts(year, month);

  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7; // 周一起始
  const daysInMonth = new Date(year, month, 0).getDate();
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const now = currentMonth();
  const isCurrentMonth = now.year === year && now.month === month;

  const cells: Array<{ day: number | null; posts: Array<{ id: string; title: string; slug: string }> }> = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push({ day: null, posts: [] });
  for (let d = 1; d <= daysInMonth; d += 1) cells.push({ day: d, posts: byDay.get(d) || [] });
  while (cells.length % 7 !== 0) cells.push({ day: null, posts: [] });

  const totalPosts = [...byDay.values()].reduce((sum, list) => sum + list.length, 0);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, day: "2-digit" }).formatToParts(new Date());
  const todayDay = isCurrentMonth ? Number(today.find((p) => p.type === "day")?.value) : -1;

  return <>
    <PageHero eyebrow="Writing calendar" title="写作日历" description="把每一篇故事放回它诞生的那一天。按月翻页，看看星屿在每个日期留下了什么。">
      <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-white/40">
        <span className="flex items-center gap-1.5"><CalendarDays size={14} />{year} 年 {MONTH_NAMES[month - 1]}</span>
        <span className="flex items-center gap-1.5"><Sparkles size={14} />本月 {totalPosts} 篇公开文章</span>
      </div>
    </PageHero>

    <div className="section-shell max-w-5xl">
      <div className="glass-panel rounded-[24px] p-4 md:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link href={`/calendar?month=${monthKey(prev.year, prev.month)}`} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[.06] text-white/70 transition hover:bg-white/15" aria-label="上个月"><ChevronLeft size={16} /></Link>
            <div className="min-w-[140px] text-center font-display text-lg text-white/85">{year} 年 {month} 月</div>
            <Link href={`/calendar?month=${monthKey(next.year, next.month)}`} className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[.06] text-white/70 transition hover:bg-white/15" aria-label="下个月"><ChevronRight size={16} /></Link>
          </div>
          {!isCurrentMonth && <Link href="/calendar" className="text-xs text-cyan-200/70 underline-offset-4 hover:underline">回到本月</Link>}
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium text-white/35 md:text-xs">
          {WEEKDAYS.map((w) => <div key={w} className="py-2">{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((cell, index) => {
            if (cell.day === null) return <div key={`blank-${index}`} className="min-h-[72px] rounded-xl border border-white/[.03] bg-white/[.015] md:min-h-[96px]" />;
            const isToday = cell.day === todayDay;
            const count = cell.posts.length;
            return (
              <div key={cell.day} className={`min-h-[72px] rounded-xl border p-1.5 md:min-h-[96px] md:p-2 ${isToday ? "border-violet-300/50 bg-violet-400/10" : "border-white/[.06] bg-white/[.03]"}`}>
                <div className={`mb-1 flex items-center justify-between ${isToday ? "text-violet-200" : "text-white/55"}`}>
                  <span className={`text-xs font-medium ${isToday ? "font-bold" : ""}`}>{cell.day}</span>
                  {count > 0 && <span className="rounded-full bg-cyan-300/15 px-1.5 text-[10px] text-cyan-200">{count}</span>}
                </div>
                <ul className="space-y-1">
                  {cell.posts.slice(0, 2).map((post) => (
                    <li key={post.id}><Link href={`/posts/${post.slug}`} className="block truncate rounded-md bg-white/[.04] px-1.5 py-1 text-[10px] text-white/65 transition hover:bg-violet-400/15 hover:text-white md:text-[11px]" title={post.title}>{post.title}</Link></li>
                  ))}
                  {count > 2 && <li className="px-1 text-[10px] text-white/35">还有 {count - 2} 篇…</li>}
                </ul>
              </div>
            );
          })}
        </div>

        {totalPosts === 0 && (
          <div className="mt-6">
            <EmptyState icon={CalendarDays} title={`${year} 年 ${month} 月还没有公开文章`} description="换个月份翻翻，或者等下一篇故事落笔。每一次发布都会在日历上点亮一格。" action={{ href: "/archive", label: "查看全部文章归档" }} />
          </div>
        )}
      </div>
      <p className="mt-6 text-center text-[11px] text-white/25">时区按 Asia/Shanghai（北京时间）计算，仅展示当前可见的公开文章。</p>
    </div>
  </>;
}
