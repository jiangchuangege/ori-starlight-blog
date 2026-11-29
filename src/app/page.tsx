import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { HeroActions } from "@/components/hero-actions";
import { HomeExtras } from "@/components/home-extras";
import { HomeFeed } from "@/components/home-feed";
import { Typewriter } from "@/components/typewriter";
import { getPosts, getTaxonomy } from "@/server/public-data";
import type { PostCardData } from "@/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "星屿日志 · 在代码与幻想之间", description: "欢迎来到星屿日志，一座收藏技术、生活、音乐与幻想的二次元个人岛屿。", alternates: { canonical: "/" } };

export default async function HomePage() {
  const [{ items, pagination }, { tags, categories }] = await Promise.all([getPosts({ pageSize: 9 }), getTaxonomy()]);
  const posts = JSON.parse(JSON.stringify(items)) as PostCardData[];
  return <>
    <section className="hero-vignette relative flex min-h-[92svh] items-center justify-center overflow-hidden px-5 pb-20 pt-28 text-center">
      <div className="relative z-10 max-w-5xl">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/15 px-4 py-2 text-[11px] tracking-wider text-white/65 backdrop-blur-xl"><Sparkles size={13} className="text-cyan-200" />WELCOME TO MY LITTLE UNIVERSE<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" /></div>
        <h1 className="text-shadow font-display text-[15vw] font-semibold leading-none tracking-[.12em] text-white sm:text-7xl md:text-8xl lg:text-[108px]">星屿<span className="gradient-text">日志</span></h1>
        <p className="mt-6 text-xs uppercase tracking-[.55em] text-white/35 md:text-sm">Starlight Island</p>
        <div className="mt-8 min-h-8 font-display text-base tracking-wide md:text-xl"><Typewriter words={["在代码与幻想之间，收集微小星光。", "愿文字有温度，愿热爱有回响。", "和 Ori 一起，走进森林深处。"]} /></div>
        <p className="mx-auto mt-5 max-w-xl text-xs leading-6 text-white/45 md:text-sm">这里记录技术、生活，以及所有不愿忘记的瞬间。<br className="max-md:hidden" />世界很大，感谢你在我的岛屿停留。</p>
        <HeroActions />
      </div>
    </section>
    <HomeFeed initialPosts={posts} initialPagination={pagination} tags={tags} categories={categories} />
    <HomeExtras categories={categories} />
  </>;
}
