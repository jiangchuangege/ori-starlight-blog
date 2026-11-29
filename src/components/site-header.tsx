"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, Monitor, Moon, Search, Sparkles, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTheme } from "./theme-provider";
import { UserMenu } from "./user-menu";
import { asset } from "./assets";

const mainLinks = [
  { href: "/", label: "首页" },
  { href: "/archive", label: "归档" },
  { href: "/music", label: "音乐" },
  { href: "/gallery", label: "相册" },
  { href: "/projects", label: "项目" },
  { href: "/about", label: "关于" },
];
const moreLinks = [
  { href: "/series", label: "系列专题", description: "沿着主题循序阅读连续故事" },
  { href: "/timeline", label: "时间线", description: "记录星光经过的轨迹" },
  { href: "/calendar", label: "写作日历", description: "按月查看每一天的公开故事" },
  { href: "/library", label: "书影游", description: "故事、画面与第九艺术" },
  { href: "/links", label: "友人帐", description: "与有趣的灵魂交换链接" },
  { href: "/guestbook", label: "留言板", description: "在星屿留下一句话" },
  { href: "/recommend", label: "收藏夹", description: "值得分享的宝藏" },
  { href: "/me", label: "我的星图", description: "我收藏的文章与阅读足迹" },
  { href: "/stats", label: "星图", description: "站点访问与内容统计" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [site, setSite] = useState({ name: "星屿日志", logo: "" });
  useEffect(() => {
    fetch("/api/v1/settings?public=true").then((response) => response.ok ? response.json() : null).then((body) => {
      if (body?.data) setSite({ name: body.data.siteName || "星屿日志", logo: asset(body.data.logo) });
    }).catch(() => undefined);
  }, []);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => { setOpen(false); setMore(false); }, [pathname]);
  const nextTheme = () => setTheme(theme === "system" ? "dark" : theme === "dark" ? "light" : "system");

  return <header className={`app-header fixed inset-x-0 top-0 z-40 transition-all duration-300 ${scrolled ? "border-b border-white/10 bg-[#0d1027]/70 shadow-lg backdrop-blur-2xl" : "bg-gradient-to-b from-black/25 to-transparent"}`}>
    <nav className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 lg:px-8" aria-label="主导航">
      <Link href="/" className="group flex items-center gap-3 text-white" aria-label="星屿日志首页">
        <span className="relative grid h-10 w-10 place-items-center rounded-[14px] border border-white/20 bg-white/10 shadow-inner backdrop-blur-xl transition group-hover:rotate-6">{site.logo ? <img src={site.logo} alt="" className="h-full w-full rounded-[14px] object-cover" /> : <Sparkles size={21} className="text-cyan-200" />}<i className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-violet-400 shadow-[0_0_12px_#a78bfa]" /></span>
        <span><strong className="block font-display text-lg tracking-[.16em]">{site.name}</strong><span className="block text-[8px] uppercase tracking-[.35em] text-white/45">Starlight Island</span></span>
      </Link>
      <div className="hidden items-center gap-1 lg:flex">
        {mainLinks.map((link) => <Link key={link.href} href={link.href} className={`relative rounded-full px-4 py-2 text-sm transition ${pathname === link.href ? "text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}>{link.label}{pathname === link.href && <motion.i layoutId="nav-active" className="absolute inset-x-4 -bottom-0.5 h-px bg-gradient-to-r from-transparent via-cyan-300 to-transparent" />}</Link>)}
        <div className="relative" onMouseLeave={() => setMore(false)}>
          <button onClick={() => setMore(!more)} onMouseEnter={() => setMore(true)} className="flex items-center gap-1 rounded-full px-4 py-2 text-sm text-white/60 hover:text-white" aria-expanded={more}>更多 <ChevronDown size={14} className={`transition ${more ? "rotate-180" : ""}`} /></button>
          <AnimatePresence>{more && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="app-header-sheet absolute right-0 top-full grid w-[430px] grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-[#13162e]/95 p-3 shadow-2xl backdrop-blur-2xl">
            {moreLinks.map((link) => <Link key={link.href} href={link.href} className="rounded-xl p-3 transition hover:bg-white/8"><span className="block text-sm text-white/85">{link.label}</span><span className="mt-1 block text-[10px] text-white/35">{link.description}</span></Link>)}
          </motion.div>}</AnimatePresence>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <Link href="/search" className="grid h-9 w-9 place-items-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white" aria-label="搜索"><Search size={17} /></Link>
        <button onClick={nextTheme} className="grid h-9 w-9 place-items-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white" aria-label={`当前主题 ${theme}，点击切换`} title={`主题：${theme}`}>{theme === "dark" ? <Moon size={17} /> : theme === "light" ? <Sun size={17} /> : <Monitor size={17} />}</button>
        <UserMenu />
        <button onClick={() => setOpen(!open)} className="grid h-9 w-9 place-items-center rounded-full text-white lg:hidden" aria-label={open ? "关闭导航" : "打开导航"}>{open ? <X size={20} /> : <Menu size={20} />}</button>
      </div>
    </nav>
    <AnimatePresence>{open && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="app-header-sheet overflow-hidden border-t border-white/10 bg-[#10132a]/95 backdrop-blur-2xl lg:hidden"><div className="grid grid-cols-2 gap-2 p-5">{[...mainLinks, ...moreLinks].map((link) => <Link key={link.href} href={link.href} className={`rounded-xl px-4 py-3 text-sm ${pathname === link.href ? "bg-violet-400/15 text-cyan-200" : "text-white/65"}`}>{link.label}</Link>)}</div></motion.div>}</AnimatePresence>
  </header>;
}
