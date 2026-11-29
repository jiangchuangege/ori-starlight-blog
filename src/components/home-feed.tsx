"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LayoutGrid, Leaf, List, Rows3, Search, SlidersHorizontal, X } from "lucide-react";
import type { Pagination as PaginationData, PostCardData } from "@/types";
import { Pagination } from "./pagination";
import { PostCard } from "./post-card";

type Taxonomy = { id: string; name: string; slug: string; count?: number };

export function HomeFeed({ initialPosts, initialPagination, tags, categories }: { initialPosts: PostCardData[]; initialPagination: PaginationData; tags: Taxonomy[]; categories: Taxonomy[] }) {
  const [posts, setPosts] = useState(initialPosts);
  const [pagination, setPagination] = useState(initialPagination);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("latest");
  const [layout, setLayout] = useState<"card" | "list" | "masonry">("card");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const first = useRef(true);

  useEffect(() => {
    const saved = localStorage.getItem("ori-post-layout");
    if (saved === "card" || saved === "list" || saved === "masonry") setLayout(saved);
  }, []);

  const load = useCallback(async (page = 1) => {
    setLoading(true); setError("");
    const params = new URLSearchParams({ page: String(page), pageSize: "9", q, tag, category, sort });
    try {
      const response = await fetch(`/api/v1/posts?${params}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "文章加载失败");
      setPosts(body.data.items || body.data);
      if (body.pagination) setPagination(body.pagination);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "网络连接失败，请重试");
    } finally { setLoading(false); }
  }, [q, tag, category, sort]);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const timer = setTimeout(() => load(1), 300);
    return () => clearTimeout(timer);
  }, [load]);

  const changeLayout = (value: typeof layout) => { setLayout(value); localStorage.setItem("ori-post-layout", value); };
  const reset = () => { setQ(""); setTag(""); setCategory(""); setSort("latest"); };

  return <section id="latest" className="section-shell scroll-mt-24">
    <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="eyebrow">Latest stories</p><h2 className="font-display text-3xl text-white">最近写下的星光</h2><p className="mt-2 text-xs text-white/40">共 {pagination.total} 篇故事，等待与你相遇</p></div><div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/15 p-1 backdrop-blur-xl"><button onClick={() => changeLayout("card")} className={`grid h-8 w-8 place-items-center rounded-full ${layout === "card" ? "bg-white/15 text-white" : "text-white/35"}`} aria-label="卡片布局"><LayoutGrid size={15} /></button><button onClick={() => changeLayout("list")} className={`grid h-8 w-8 place-items-center rounded-full ${layout === "list" ? "bg-white/15 text-white" : "text-white/35"}`} aria-label="列表布局"><List size={15} /></button><button onClick={() => changeLayout("masonry")} className={`grid h-8 w-8 place-items-center rounded-full ${layout === "masonry" ? "bg-white/15 text-white" : "text-white/35"}`} aria-label="瀑布流布局"><Rows3 size={15} /></button></div></div>
    <div className="glass-soft mb-8 rounded-[22px] p-3 md:p-4">
      <div className="flex flex-col gap-3 lg:flex-row"><label className="relative flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" size={16} /><input value={q} onChange={(event) => setQ(event.target.value.slice(0, 80))} className="form-field !pl-11" placeholder="搜索标题、正文或一段灵感…" aria-label="搜索文章" />{q && <button onClick={() => setQ("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/35" aria-label="清空搜索"><X size={15} /></button>}</label><div className="flex gap-2"><select value={category} onChange={(event) => setCategory(event.target.value)} className="form-field !w-auto !bg-[#171a35]" aria-label="按分类筛选"><option value="">全部分类</option>{categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}</select><select value={sort} onChange={(event) => setSort(event.target.value)} className="form-field !w-auto !bg-[#171a35]" aria-label="文章排序"><option value="latest">最新发布</option><option value="popular">最多阅读</option><option value="oldest">最早发布</option></select></div></div>
      <div className="mt-3 flex items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"><SlidersHorizontal size={13} className="shrink-0 text-white/25" /><button onClick={() => setTag("")} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] transition ${!tag ? "bg-violet-400/20 text-violet-200" : "text-white/40 hover:text-white"}`}>全部</button>{tags.map((item) => <button key={item.id} onClick={() => setTag(tag === item.slug ? "" : item.slug)} className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] transition ${tag === item.slug ? "bg-violet-400/20 text-violet-200" : "text-white/40 hover:bg-white/5 hover:text-white"}`}>#{item.name} <span className="opacity-40">{item.count ?? ""}</span></button>)}</div>
    </div>
    {error && <div className="mb-6 rounded-xl border border-rose-300/20 bg-rose-400/10 p-4 text-sm text-rose-100">{error}<button onClick={() => load(pagination.page)} className="ml-3 underline">重试</button></div>}
    <div className={`${layout === "list" ? "grid gap-5" : layout === "masonry" ? "columns-1 gap-6 md:columns-2 lg:columns-3 [&>article]:mb-6 [&>article]:break-inside-avoid" : "grid gap-6 md:grid-cols-2 lg:grid-cols-3"} ${loading ? "opacity-50" : ""}`}>
      {posts.map((post, index) => <PostCard key={post.id} post={post} index={index} layout={layout} />)}
    </div>
    {!loading && !posts.length && <div className="glass-panel rounded-[28px] py-20 text-center"><Leaf className="mx-auto mb-4 text-cyan-300" size={34} /><h3 className="font-display text-xl">森林里没有找到这篇故事</h3><p className="mt-2 text-xs opacity-50">换个关键词，或者清除筛选后再看看。</p><button onClick={reset} className="ghost-button mt-6">清除全部筛选</button></div>}
    <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={load} />
  </section>;
}
