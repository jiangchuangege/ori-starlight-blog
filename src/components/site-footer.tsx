"use client";

import Link from "next/link";
import { Heart, Rss, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

export function SiteFooter() {
  const [days, setDays] = useState(0);
  useEffect(() => setDays(Math.max(1, Math.floor((Date.now() - new Date("2026-01-01").getTime()) / 86400000))), []);
  return <footer className="app-footer relative mt-24 border-t border-white/10 bg-[#090c21]/75 pb-24 pt-12 text-white/45 backdrop-blur-2xl md:pb-12">
    <div className="mx-auto grid max-w-7xl gap-10 px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
      <div><div className="mb-4 flex items-center gap-2 text-white"><Sparkles size={18} className="text-cyan-300" /><strong className="font-display tracking-widest">星屿日志</strong></div><p className="max-w-sm text-xs leading-6">在代码与幻想之间，收集每一个值得被记住的瞬间。愿这座小小的岛屿，也能照亮你的某段旅程。</p><p className="mt-4 flex items-center gap-1 text-xs">Made with <Heart size={12} className="fill-rose-400 text-rose-400" /> and a little starlight.</p></div>
      <div><h3 className="mb-4 text-xs font-semibold uppercase tracking-[.2em] text-white/70">探索星屿</h3><div className="grid grid-cols-2 gap-3 text-xs"><Link href="/archive" className="hover:text-cyan-300">文章归档</Link><Link href="/music" className="hover:text-cyan-300">星屿电台</Link><Link href="/gallery" className="hover:text-cyan-300">光影相册</Link><Link href="/links" className="hover:text-cyan-300">友人帐</Link><Link href="/subscribe" className="hover:text-cyan-300">订阅更新</Link><Link href="/support" className="hover:text-cyan-300">请我喝茶</Link></div></div>
      <div><h3 className="mb-4 text-xs font-semibold uppercase tracking-[.2em] text-white/70">站点信息</h3><div className="space-y-3 text-xs"><p>星屿已运行 <span className="text-cyan-300">{days || "—"}</span> 天</p><p>当前版本 v1.0.0</p><Link href="/rss.xml" className="flex items-center gap-1.5 hover:text-cyan-300"><Rss size={13} /> RSS 订阅</Link><div className="flex gap-3"><Link href="/privacy" className="hover:text-white">隐私政策</Link><Link href="/terms" className="hover:text-white">用户协议</Link></div></div></div>
    </div>
    <div className="mx-auto mt-10 flex max-w-7xl flex-col gap-2 border-t border-white/5 px-6 pt-6 text-[11px] md:flex-row md:items-center md:justify-between lg:px-8"><p>© {new Date().getFullYear()} 星屿日志 · 保留所有权利</p><p>如有问题，请联系邮箱：<a href="mailto:2314083421@qq.com" className="hover:text-cyan-300">2314083421@qq.com</a></p></div>
  </footer>;
}
