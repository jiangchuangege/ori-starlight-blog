"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Clock3, Eye, History, Search, Sparkles, TrendingUp, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Pagination as PaginationData, PostCardData } from "@/types";
import { Pagination } from "./pagination";

function Highlight({ text, keyword }: { text: string; keyword: string }) {
  if (!keyword.trim()) return <>{text}</>;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return <>{text.split(new RegExp(`(${escaped})`, "ig")).map((part, index) => part.toLowerCase() === keyword.toLowerCase() ? <mark key={index} className="rounded bg-cyan-300/20 px-0.5 text-cyan-200">{part}</mark> : part)}</>;
}

export function SearchExperience({ initialQuery, hotWords }: { initialQuery: string; hotWords: string[] }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [results, setResults] = useState<PostCardData[]>([]);
  const [pagination, setPagination] = useState<PaginationData>({ page: 1, pageSize: 10, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => { try { setHistory(JSON.parse(localStorage.getItem("ori-search-history") || "[]")); } catch {} }, []);

  const search = useCallback(async (keyword: string, page = 1) => {
    if (!keyword.trim()) { setResults([]); setActiveQuery(""); return; }
    abort.current?.abort(); abort.current = new AbortController();
    setLoading(true); setError(""); setActiveQuery(keyword);
    router.replace(`/search?q=${encodeURIComponent(keyword)}&page=${page}`, { scroll: false });
    try {
      const response = await fetch(`/api/v1/search?q=${encodeURIComponent(keyword)}&page=${page}&pageSize=10`, { signal: abort.current.signal });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "搜索失败");
      setResults(body.data?.items || body.data || []); setPagination(body.pagination || { page, pageSize: 10, total: 0, totalPages: 1 });
      const nextHistory = [keyword, ...history.filter((item) => item !== keyword)].slice(0, 8);
      setHistory(nextHistory); localStorage.setItem("ori-search-history", JSON.stringify(nextHistory));
    } catch (reason) { if (reason instanceof Error && reason.name !== "AbortError") setError(reason.message); } finally { setLoading(false); }
  }, [history, router]);

  useEffect(() => { if (initialQuery) search(initialQuery, 1); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const timer = setTimeout(() => { if (query.trim() && query !== activeQuery) search(query.trim()); }, 450); return () => clearTimeout(timer); }, [query, activeQuery, search]);
  const choose = (word: string) => { setQuery(word); search(word); };

  return <div className="section-shell max-w-5xl">
    <div className="relative"><Search className="absolute left-5 top-1/2 -translate-y-1/2 text-cyan-200/50" size={22} /><input autoFocus value={query} onChange={(event) => setQuery(event.target.value.slice(0, 100))} onKeyDown={(event) => { if (event.key === "Enter") search(query.trim()); }} placeholder="输入关键词，寻找散落的星光…" className="h-16 w-full rounded-2xl border border-white/15 bg-[#15182f]/75 pl-14 pr-14 text-base text-white shadow-2xl backdrop-blur-2xl outline-none transition focus:border-violet-400/50 focus:ring-4 focus:ring-violet-400/10" aria-label="搜索关键词" />{query && <button onClick={() => { setQuery(""); setResults([]); setActiveQuery(""); router.replace("/search"); }} className="absolute right-5 top-1/2 -translate-y-1/2 text-white/35 hover:text-white" aria-label="清空"><X size={19} /></button>}</div>
    {!activeQuery && <div className="mt-8 grid gap-5 md:grid-cols-2"><section className="glass-panel rounded-2xl p-5"><h2 className="flex items-center gap-2 text-xs font-medium"><TrendingUp size={15} className="text-rose-300" />热门搜索</h2><div className="mt-4 flex flex-wrap gap-2">{(hotWords.length ? hotWords : ["Next.js", "Ori", "生活", "前端", "音乐"]).map((word) => <button key={word} onClick={() => choose(word)} className="rounded-full bg-white/5 px-3 py-1.5 text-xs opacity-60 hover:bg-violet-400/15 hover:opacity-100">{word}</button>)}</div></section><section className="glass-panel rounded-2xl p-5"><h2 className="flex items-center gap-2 text-xs font-medium"><History size={15} className="text-cyan-300" />搜索历史</h2>{history.length ? <div className="mt-4 flex flex-wrap gap-2">{history.map((word) => <button key={word} onClick={() => choose(word)} className="rounded-full bg-white/5 px-3 py-1.5 text-xs opacity-60 hover:opacity-100">{word}</button>)}<button onClick={() => { setHistory([]); localStorage.removeItem("ori-search-history"); }} className="px-2 text-[10px] opacity-35 hover:opacity-80">清空</button></div> : <p className="mt-4 text-xs opacity-35">搜索记录仅保存在你的浏览器中。</p>}</section></div>}
    {error && <div className="mt-6 rounded-xl bg-rose-400/10 p-4 text-sm text-rose-200">{error}<button onClick={() => search(activeQuery, pagination.page)} className="ml-3 underline">重试</button></div>}
    {loading && <div className="mt-8 space-y-4">{[1, 2, 3].map((item) => <div key={item} className="skeleton h-32 rounded-2xl" />)}</div>}
    {!loading && activeQuery && <><p className="mb-5 mt-8 text-xs text-white/40">为 “<span className="text-cyan-200">{activeQuery}</span>” 找到 {pagination.total} 条结果</p><AnimatePresence mode="popLayout"><div className="space-y-4">{results.map((post, index) => <motion.article layout key={post.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .04 }} className="glass-panel group rounded-2xl p-5 md:p-6"><Link href={`/posts/${post.slug}`}><h2 className="flex items-start justify-between gap-4 font-display text-xl leading-8 group-hover:text-violet-300"><Highlight text={post.title} keyword={activeQuery} /><ArrowUpRight className="shrink-0 opacity-25" size={18} /></h2></Link><p className="mt-2 line-clamp-2 text-xs leading-6 opacity-50"><Highlight text={post.excerpt} keyword={activeQuery} /></p><div className="mt-4 flex items-center gap-4 text-[10px] opacity-35"><span className="flex items-center gap-1"><Clock3 size={11} />{post.readingTime} 分钟</span><span className="flex items-center gap-1"><Eye size={11} />{post.views} 阅读</span><span>{post.category?.name}</span></div></motion.article>)}</div></AnimatePresence>{!results.length && <div className="glass-panel mt-6 rounded-[28px] p-12 text-center"><Sparkles className="mx-auto text-violet-300" /><h2 className="mt-4 font-display text-xl">这颗关键词还没有星光</h2><p className="mt-2 text-xs opacity-45">试试更短的关键词，或者从这些方向开始：</p><div className="mt-5 flex flex-wrap justify-center gap-2">{["前端", "Ori", "生活"].map((word) => <button key={word} onClick={() => choose(word)} className="ghost-button !px-4 !py-2 !text-xs">{word}</button>)}</div></div>}<Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={(page) => search(activeQuery, page)} /></>}
  </div>;
}
