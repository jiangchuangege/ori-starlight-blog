"use client";

import Link from "next/link";
import { ArrowLeft, Home, Leaf, Search } from "lucide-react";

export default function NotFound() {
  return <div className="section-shell relative grid min-h-[86vh] place-items-center overflow-hidden pt-24 text-center"><div className="absolute font-display text-[28vw] font-bold leading-none text-white/[.025]">404</div><div className="relative"><div className="mx-auto mb-6 grid h-28 w-28 animate-float place-items-center rounded-[36px] border border-white/15 bg-white/[.06] text-cyan-200 shadow-2xl backdrop-blur-xl"><Leaf size={46} /></div><p className="text-xs uppercase tracking-[.5em] text-cyan-200/60">Lost in the forest</p><h1 className="mt-4 font-display text-4xl text-white md:text-5xl">这片森林还没有路径</h1><p className="mx-auto mt-5 max-w-md text-sm leading-7 text-white/50">也许页面被风带走了，也许它从未存在。跟着微光回到星屿吧。</p><div className="mt-8 flex flex-wrap justify-center gap-3"><Link href="/" className="anime-button"><Home size={16} />返回首页</Link><Link href="/search" className="ghost-button"><Search size={16} />搜索文章</Link></div><button onClick={() => history.back()} className="mx-auto mt-6 flex items-center gap-1 text-xs text-white/35 hover:text-white"><ArrowLeft size={13} />回到上一页</button></div></div>;
}
