"use client";

import { ArrowUp, AArrowDown, AArrowUp, ListTree, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import type { TocItem } from "./markdown-utils";
import { useTheme } from "./theme-provider";

export function ReadingProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const update = () => {
      const article = document.getElementById("article-content");
      if (!article) return;
      const start = article.getBoundingClientRect().top + window.scrollY - 150;
      const distance = Math.max(1, article.offsetHeight - window.innerHeight + 250);
      setProgress(Math.max(0, Math.min(100, ((window.scrollY - start) / distance) * 100)));
    };
    update(); window.addEventListener("scroll", update, { passive: true }); window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, []);
  return <div className="fixed inset-x-0 top-0 z-50 h-[2px] bg-transparent" aria-hidden="true"><div className="h-full bg-gradient-to-r from-violet-400 via-fuchsia-300 to-cyan-300 transition-[width] duration-100" style={{ width: `${progress}%` }} /></div>;
}

export function TableOfContents({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState("");
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) setActive(entry.target.id); }), { rootMargin: "-15% 0px -70%" });
    items.forEach((item) => { const element = document.getElementById(item.id); if (element) observer.observe(element); });
    return () => observer.disconnect();
  }, [items]);
  if (!items.length) return null;
  return <nav className="glass-panel sticky top-24 max-h-[65vh] overflow-y-auto rounded-2xl p-5" aria-label="文章目录"><h2 className="mb-4 flex items-center gap-2 text-xs font-semibold"><ListTree size={15} className="text-violet-300" />本文目录</h2><div className="space-y-1">{items.map((item) => <a key={item.id} href={`#${item.id}`} className={`block border-l py-1.5 pr-2 text-[11px] leading-5 transition ${item.level === 3 ? "pl-7" : "pl-3"} ${active === item.id ? "border-cyan-300 text-cyan-200" : "border-white/10 opacity-45 hover:opacity-90"}`}>{item.text}</a>)}</div></nav>;
}

export function ReadingControls({ fontSize, setFontSize }: { fontSize: number; setFontSize: (value: number) => void }) {
  const { resolved, setTheme } = useTheme();
  const [top, setTop] = useState(false);
  useEffect(() => { const update = () => setTop(window.scrollY > 600); window.addEventListener("scroll", update, { passive: true }); return () => window.removeEventListener("scroll", update); }, []);
  return <div className="fixed bottom-24 left-5 z-30 flex flex-col gap-1 rounded-2xl border border-white/10 bg-[#11142d]/75 p-1.5 text-white shadow-xl backdrop-blur-xl max-md:left-auto max-md:right-3 max-md:bottom-20">
    <button onClick={() => setFontSize(Math.min(21, fontSize + 1))} className="player-icon" aria-label="增大正文字体"><AArrowUp size={16} /></button><button onClick={() => setFontSize(Math.max(14, fontSize - 1))} className="player-icon" aria-label="减小正文字体"><AArrowDown size={16} /></button><button onClick={() => setTheme(resolved === "dark" ? "light" : "dark")} className="player-icon" aria-label="切换阅读主题">{resolved === "dark" ? <Sun size={15} /> : <Moon size={15} />}</button>{top && <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="player-icon text-cyan-300" aria-label="回到顶部"><ArrowUp size={16} /></button>}
  </div>;
}
