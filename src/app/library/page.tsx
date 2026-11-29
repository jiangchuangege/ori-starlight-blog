import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Film, Gamepad2, LibraryBig, Search, Star } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { PageHero } from "@/components/page-hero";
import { ServerPagination } from "@/components/server-pagination";
import { EmptyState } from "@/components/public-extras/empty-state";
import { pageNumber, parseStringArray, safeUrl } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "星屿馆藏", description: "岛主的书单、影单与游戏清单，记录评分、进度和那些值得分享的感受。", alternates: { canonical: "/library" } };

const pageSize = 12;
const kinds = [{ value: "book", label: "书籍", icon: BookOpen }, { value: "movie", label: "影视", icon: Film }, { value: "game", label: "游戏", icon: Gamepad2 }];
const kindLabel = (kind: string) => kinds.find((item) => item.value === kind)?.label || kind;
const statusLabel = (kind: string, status: string) => {
  const labels: Record<string, Record<string, string>> = {
    book: { completed: "已读完", reading: "阅读中", wishlist: "想读", paused: "暂搁", dropped: "弃读" },
    movie: { completed: "已看过", watching: "观看中", wishlist: "想看", paused: "暂搁", dropped: "弃看" },
    game: { completed: "已通关", playing: "游玩中", wishlist: "想玩", paused: "暂搁", dropped: "弃玩" },
  };
  return labels[kind]?.[status] || ({ completed: "已完成", wishlist: "心愿单", inProgress: "进行中" } as Record<string, string>)[status] || status;
};

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string; page?: string }> }) {
  const query = await searchParams;
  const kind = kinds.some((item) => item.value === query.kind) ? query.kind : undefined;
  const q = (query.q || "").trim().slice(0, 80);
  const where: Prisma.LibraryItemWhereInput = { ...(kind ? { kind } : {}), ...(q ? { OR: [{ title: { contains: q } }, { review: { contains: q } }, { tags: { contains: q } }] } : {}) };
  const total = await prisma.libraryItem.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageNumber(query.page), totalPages);
  const items = await prisma.libraryItem.findMany({ where, orderBy: [{ sort: "asc" }, { createdAt: "desc" }], skip: (page - 1) * pageSize, take: pageSize });
  const filters = { ...(kind ? { kind } : {}), ...(q ? { q } : {}) };

  return <>
    <PageHero eyebrow="A collection of other worlds" title="星屿馆藏" description="书页、银幕与游戏世界，都是理解生活的另一扇窗。这里记录真实的进度、评分与私人短评。"><div className="mt-6 flex items-center gap-2 text-xs text-cyan-200/60"><LibraryBig size={14} />当前筛选共 {total} 件馆藏</div></PageHero>
    <div className="section-shell space-y-7">
      <div className="glass-panel rounded-[24px] p-4 md:flex md:items-center md:justify-between md:gap-5 md:p-5">
        <nav className="flex flex-wrap gap-2" aria-label="馆藏类型"><Link href={q ? `/library?q=${encodeURIComponent(q)}` : "/library"} className={`ghost-button !px-4 !py-2 !text-xs ${!kind ? "!border-violet-300/30 !bg-violet-400/15" : ""}`} aria-current={!kind ? "page" : undefined}><LibraryBig size={13} />全部</Link>{kinds.map((item) => { const params = new URLSearchParams({ kind: item.value, ...(q ? { q } : {}) }); return <Link key={item.value} href={`/library?${params}`} className={`ghost-button !px-4 !py-2 !text-xs ${kind === item.value ? "!border-violet-300/30 !bg-violet-400/15" : ""}`} aria-current={kind === item.value ? "page" : undefined}><item.icon size={13} />{item.label}</Link>; })}</nav>
        <form method="GET" className="mt-4 flex gap-2 md:mt-0 md:min-w-[320px]" role="search"><label className="sr-only" htmlFor="library-search">搜索馆藏</label>{kind && <input type="hidden" name="kind" value={kind} />}<input id="library-search" className="form-field !py-2.5 !text-xs" type="search" name="q" defaultValue={q} maxLength={80} placeholder="搜索标题、短评或标签" /><button className="anime-button shrink-0 !px-4 !py-2.5 !text-xs" aria-label="搜索馆藏"><Search size={14} /><span className="max-sm:hidden">搜索</span></button></form>
      </div>

      {items.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{items.map((item) => {
        const Icon = kinds.find((kindItem) => kindItem.value === item.kind)?.icon || BookOpen;
        const cover = safeUrl(item.cover, true);
        const tags = parseStringArray(item.tags);
        const rating = Math.min(5, Math.max(0, item.rating));
        return <article key={item.id} className="glass-panel card-shine group overflow-hidden rounded-[24px] transition hover:-translate-y-1 hover:border-violet-300/25">
          <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-violet-500/15 via-[#15182f] to-cyan-300/10">{cover ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={cover} alt={`《${item.title}》封面`} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /></> : <div className="grid h-full place-items-center"><Icon size={45} className="text-violet-200/30" aria-hidden="true" /></div>}<div className="absolute inset-0 bg-gradient-to-t from-[#10132b]/90 via-transparent to-transparent" /><span className="absolute left-4 top-4 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[10px] text-white/65 backdrop-blur-xl">{kindLabel(item.kind)}</span><span className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-2"><span className="rounded-full bg-violet-400/20 px-2.5 py-1 text-[10px] text-violet-100 backdrop-blur-xl">{statusLabel(item.kind, item.status)}</span><span className="flex items-center gap-1 text-xs text-amber-200"><Star size={12} className="fill-current" />{item.rating.toFixed(1)}</span></span></div>
          <div className="p-5"><h2 className="line-clamp-2 min-h-12 font-display text-lg leading-6 text-white/85">{item.title}</h2><div className="mt-3 flex gap-1" aria-label={`评分 ${item.rating.toFixed(1)} 分，满分 5 分`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={12} className={index < Math.round(rating) ? "fill-amber-300/70 text-amber-300" : "text-white/10"} aria-hidden="true" />)}</div><p className="mt-4 line-clamp-3 min-h-[60px] text-xs leading-5 text-white/45">{item.review || "岛主还没有写下短评，先把这份相遇收藏起来。"}</p>{tags.length > 0 && <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="馆藏标签">{tags.slice(0, 3).map((tag) => <li key={tag} className="text-[10px] text-cyan-200/45">#{tag}</li>)}</ul>}</div>
        </article>;
      })}</div> : <EmptyState icon={LibraryBig} title={q || kind ? "没有找到相符的馆藏" : "书架正在等待第一本书"} description={q || kind ? "试试更短的关键词，或切换到其他类型。每一次探索都可能遇见新的世界。" : "书籍、影视与游戏会在阅读或体验后慢慢收录，欢迎过段时间再来。"} action={{ href: "/library", label: q || kind ? "清除筛选" : "浏览全部馆藏" }} />}
      <ServerPagination page={page} totalPages={totalPages} basePath="/library" query={filters} />
    </div>
  </>;
}
