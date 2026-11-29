import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Compass, ExternalLink, Star } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { safeUrl } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "星光推荐", description: "岛主亲自挑选的网站、工具与内容，每一条推荐都附上真实的推荐理由。", alternates: { canonical: "/recommend" } };

const categoryNames: Record<string, string> = { website: "值得停靠的网站", tool: "顺手的创造工具", article: "值得一读的内容", music: "耳朵的宝藏", book: "书页里的宇宙", other: "更多私藏" };

export default async function RecommendPage() {
  const recommendations = await prisma.recommendation.findMany({ where: { enabled: true }, orderBy: [{ category: "asc" }, { sort: "asc" }, { createdAt: "desc" }] });
  const groups = recommendations.reduce<Map<string, typeof recommendations>>((result, item) => {
    result.set(item.category, [...(result.get(item.category) || []), item]);
    return result;
  }, new Map());

  return <>
    <PageHero eyebrow="Personally curated" title="星光推荐" description="不是算法的猜测，而是真实使用过、阅读过之后的分享。愿这些私藏也能为你的旅途带来一点帮助。"><div className="mt-6 flex items-center gap-2 text-xs text-amber-100/60"><Star size={14} />{recommendations.length} 条认真推荐</div></PageHero>
    <div className="section-shell space-y-12">
      {groups.size ? [...groups.entries()].map(([category, items]) => <section key={category} aria-labelledby={`recommend-${category}`}>
        <div className="mb-5 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-300/10 text-amber-200"><Compass size={18} /></span><div><p className="text-[10px] uppercase tracking-[.2em] text-white/25">{category}</p><h2 id={`recommend-${category}`} className="mt-1 font-display text-xl">{categoryNames[category] || category}</h2></div><span className="ml-auto text-[10px] text-white/25">{items.length} 条</span></div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{items.map((item, index) => {
          const href = safeUrl(item.url, true);
          const internal = href?.startsWith("/") || false;
          const body = <><div className="flex items-start justify-between gap-4"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-400/20 to-cyan-300/10 font-display text-base text-violet-100">{(index + 1).toString().padStart(2, "0")}</span><span className="grid h-8 w-8 place-items-center rounded-full border border-white/5 text-white/20 transition group-hover:border-cyan-200/20 group-hover:text-cyan-200">{internal ? <ArrowRight size={14} /> : <ArrowUpRight size={14} />}</span></div><h3 className="mt-5 font-display text-lg text-white/85 transition group-hover:text-violet-200">{item.title}</h3><p className="mt-3 text-xs leading-6 text-white/45"><span className="mr-2 text-amber-200/60">推荐理由</span>{item.reason || "一份等待你亲自探索的私藏。"}</p>{href && <p className="mt-5 flex items-center gap-1.5 border-t border-white/5 pt-4 text-[10px] text-white/25">{internal ? <ArrowRight size={11} /> : <ExternalLink size={11} />}{internal ? "站内直达" : "前往外部站点"}</p>}</>;
          if (!href) return <article key={item.id} className="glass-panel group rounded-[24px] p-6">{body}</article>;
          return internal ? <Link key={item.id} href={href} className="glass-panel card-shine group rounded-[24px] p-6 transition hover:-translate-y-1 hover:border-violet-300/25">{body}</Link> : <a key={item.id} href={href} target="_blank" rel="noopener noreferrer" className="glass-panel card-shine group rounded-[24px] p-6 transition hover:-translate-y-1 hover:border-violet-300/25" aria-label={`访问推荐：${item.title}（新窗口）`}>{body}</a>;
        })}</div>
      </section>) : <EmptyState icon={Compass} title="推荐清单还在认真挑选" description="这里没有自动生成的人气榜单。只有真正值得分享的内容，才会被岛主放进这份清单。" action={{ href: "/links", label: "先逛逛友人帐" }} />}
    </div>
  </>;
}
