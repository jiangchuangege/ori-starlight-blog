import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bookmark, Clock3, History, Sparkles } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { MeLibrary, type MeItem } from "@/components/me-library";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "我的星图", description: "查看你收藏的文章与最近的阅读足迹。", robots: { index: false, follow: false } };

function readableWhere() {
  const now = new Date();
  return {
    deletedAt: null,
    status: "published",
    publishedAt: { lte: now },
    visibility: { in: ["public", "password", "login"] },
    AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }],
  };
}

type Props = { searchParams: Promise<{ tab?: string }> };

export default async function MePage({ searchParams }: Props) {
  const user = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent("/me")}`);
  const { tab } = await searchParams;
  const active = tab === "history" ? "history" : "favorites";
  const where = { userId: user.id, post: readableWhere() };
  const postSelect = { id: true, title: true, slug: true, excerpt: true, cover: true, readingTime: true, visibility: true, category: { select: { name: true } } };
  const [favoriteRows, historyRows, favoriteTotal, historyTotal] = await Promise.all([
    prisma.favorite.findMany({ where, include: { post: { select: postSelect } }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.readingHistory.findMany({ where, include: { post: { select: postSelect } }, orderBy: { viewedAt: "desc" }, take: 50 }),
    prisma.favorite.count({ where }),
    prisma.readingHistory.count({ where }),
  ]);
  const favorites: MeItem[] = favoriteRows.map((row) => ({ id: row.id, at: row.createdAt.toISOString(), post: row.post }));
  const history: MeItem[] = historyRows.map((row) => ({ id: row.id, at: row.viewedAt.toISOString(), post: row.post }));

  return <>
    <PageHero eyebrow="Your own constellation" title="我的星图" description="被点亮的文字与走过的阅读足迹，只对你自己可见。">
      <div className="mt-6 flex flex-wrap gap-4 text-xs text-white/40"><span className="flex items-center gap-1.5"><Bookmark size={14} />收藏 {favoriteTotal} 篇</span><span className="flex items-center gap-1.5"><History size={14} />历史 {historyTotal} 篇</span><span className="flex items-center gap-1.5"><Sparkles size={14} />{user.username}</span></div>
    </PageHero>
    <div className="section-shell max-w-4xl">
      <nav className="mb-6 flex gap-2" aria-label="我的内容切换">
        <Link href="/me" aria-current={active === "favorites" ? "page" : undefined} className={`ghost-button !px-4 !py-2 !text-xs ${active === "favorites" ? "!border-violet-300/35 !bg-violet-400/15 !text-violet-100" : ""}`}><Bookmark size={13} />我的收藏</Link>
        <Link href="/me?tab=history" aria-current={active === "history" ? "page" : undefined} className={`ghost-button !px-4 !py-2 !text-xs ${active === "history" ? "!border-violet-300/35 !bg-violet-400/15 !text-violet-100" : ""}`}><Clock3 size={13} />阅读历史</Link>
      </nav>
      <MeLibrary mode={active} items={active === "favorites" ? favorites : history} />
    </div>
  </>;
}
