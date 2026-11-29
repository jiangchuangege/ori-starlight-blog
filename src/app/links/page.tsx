import type { Metadata } from "next";
import { ExternalLink, HeartHandshake, Link2, Users } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { FriendLinkForm } from "@/components/public-extras/friend-link-form";
import { safeUrl } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "友人帐", description: "收藏真诚而有趣的独立站点，也欢迎你的岛屿加入。", alternates: { canonical: "/links" } };

const categoryNames: Record<string, string> = { friends: "友人帐", tech: "技术与创造", life: "生活与灵感", other: "更多星光" };

export default async function LinksPage() {
  const links = await prisma.friendLink.findMany({ where: { status: "approved" }, orderBy: [{ category: "asc" }, { sort: "asc" }, { createdAt: "desc" }] });
  const groups = links.reduce<Map<string, typeof links>>((result, link) => {
    const items = result.get(link.category) || [];
    items.push(link);
    result.set(link.category, items);
    return result;
  }, new Map());

  return <>
    <PageHero eyebrow="Across the digital ocean" title="友人帐" description="每一个独立站点都是一座有温度的岛屿。很高兴在信息的海洋里，与这些有趣的灵魂相遇。"><div className="mt-6 flex items-center gap-2 text-xs text-cyan-200/60"><Users size={14} />已连接 {links.length} 座岛屿</div></PageHero>
    <div className="section-shell space-y-10">
      {groups.size ? [...groups.entries()].map(([category, items]) => <section key={category} aria-labelledby={`links-${category}`}>
        <div className="mb-5 flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-300/10 text-cyan-200"><HeartHandshake size={17} /></span><div><h2 id={`links-${category}`} className="font-display text-xl">{categoryNames[category] || category}</h2><p className="mt-1 text-[10px] text-white/30">{items.length} 个站点</p></div></div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((link) => {
          const href = safeUrl(link.url);
          const avatar = safeUrl(link.avatar, true);
          const content = <><div className="flex items-center gap-4">{avatar ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={avatar} alt={`${link.name}的站点头像`} loading="lazy" className="h-14 w-14 shrink-0 rounded-2xl border border-white/10 object-cover bg-white/5" /></> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-400/25 to-cyan-300/15 font-display text-xl text-violet-100" aria-hidden="true">{link.name.slice(0, 1)}</span>}<div className="min-w-0 flex-1"><h3 className="truncate font-display text-lg text-white/85 transition group-hover:text-violet-200">{link.name}</h3><p className="mt-1 truncate text-[10px] text-white/25">{href ? new URL(href).hostname : "站点链接暂不可用"}</p></div><ExternalLink size={15} className="shrink-0 text-white/20 transition group-hover:-translate-y-0.5 group-hover:text-cyan-200" /></div><p className="mt-5 line-clamp-2 min-h-10 text-xs leading-5 text-white/45">{link.description || "一座等待你探索的独立小岛。"}</p></>;
          return href ? <a key={link.id} href={href} target="_blank" rel="noopener noreferrer" className="glass-panel card-shine group rounded-[24px] p-5 transition hover:-translate-y-1 hover:border-violet-300/25" aria-label={`访问 ${link.name}（新窗口）`}>{content}</a> : <article key={link.id} className="glass-panel group rounded-[24px] p-5">{content}</article>;
        })}</div>
      </section>) : <EmptyState icon={Link2} title="友人帐还留着第一页" description="暂时没有公开展示的友情链接。如果你也有一座认真经营的小站，欢迎成为第一位同行者。" action={{ href: "#apply", label: "申请第一枚友链" }} />}

      <section id="apply" className="scroll-mt-28" aria-label="申请友情链接"><FriendLinkForm categories={[...groups.keys()]} /></section>
    </div>
  </>;
}
