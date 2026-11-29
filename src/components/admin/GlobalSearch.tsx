"use client";

import Link from "next/link";
import { FileText, Image, LoaderCircle, MessageSquare, Music2, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, normalizeList, queryString } from "./api";
import { EmptyState, Input, Modal } from "./ui";

interface Result { id: string; title: string; subtitle?: string; href: string }
interface Groups { posts: Result[]; comments: Result[]; media: Result[]; music: Result[] }
const emptyGroups: Groups = { posts: [], comments: [], media: [], music: [] };

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<Groups>(emptyGroups);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (keyword: string) => {
    if (!keyword.trim()) { setGroups(emptyGroups); return; }
    setLoading(true);
    const search = queryString({ search: keyword.trim(), page: 1, pageSize: 5 });
    const [posts, comments, media, music] = await Promise.allSettled([
      api<unknown>(`/posts${search}`), api<unknown>(`/comments${search}`), api<unknown>(`/media${search}`), api<unknown>(`/music${search}`),
    ]);
    const next: Groups = { posts: [], comments: [], media: [], music: [] };
    if (posts.status === "fulfilled") next.posts = normalizeList<Record<string, string>>(posts.value.data).map((item) => ({ id: item.id, title: item.title || "无标题", subtitle: item.status, href: `/admin/posts/${item.id}` }));
    if (comments.status === "fulfilled") next.comments = normalizeList<Record<string, string>>(comments.value.data).map((item) => ({ id: item.id, title: item.content || "无内容", subtitle: item.nickname, href: `/admin/comments?search=${encodeURIComponent(keyword)}` }));
    if (media.status === "fulfilled") next.media = normalizeList<Record<string, string>>(media.value.data).map((item) => ({ id: item.id, title: item.originalName || item.filename, subtitle: item.mimeType, href: `/admin/media?search=${encodeURIComponent(keyword)}` }));
    if (music.status === "fulfilled") next.music = normalizeList<Record<string, string>>(music.value.data).map((item) => ({ id: item.id, title: item.name, subtitle: item.artist, href: `/admin/music?search=${encodeURIComponent(keyword)}` }));
    setGroups(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(query), 300);
    return () => window.clearTimeout(timer);
  }, [query, load]);

  useEffect(() => { if (!open) { setQuery(""); setGroups(emptyGroups); } }, [open]);
  const sections = [
    { key: "posts" as const, label: "文章", icon: FileText },
    { key: "comments" as const, label: "评论", icon: MessageSquare },
    { key: "media" as const, label: "媒体", icon: Image },
    { key: "music" as const, label: "音乐", icon: Music2 },
  ];
  const hasResults = sections.some((section) => groups[section.key].length > 0);

  return (
    <Modal open={open} onClose={onClose} title="全局搜索" description="跨文章、评论、媒体与音乐快速定位内容" size="lg">
      <div className="p-5">
        <div className="relative"><Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" /><Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="输入标题、内容或文件名…" className="h-12 pl-11 pr-10 text-base" aria-label="全局搜索关键词" />{loading && <LoaderCircle className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-violet-500" />}</div>
        <div className="mt-5 min-h-48">
          {!query.trim() ? <EmptyState title="搜索整个站点" description="输入关键词即可检索多个内容模块，也可使用 Ctrl / ⌘ + K 快速唤起。" /> : !loading && !hasResults ? <EmptyState title="未找到相关内容" description="试试更短的关键词或其他词语。" /> : <div className="space-y-5">{sections.map((section) => groups[section.key].length > 0 && <section key={section.key}><h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400"><section.icon className="h-4 w-4" />{section.label}<span>{groups[section.key].length}</span></h3><div className="space-y-1">{groups[section.key].map((result) => <Link key={result.id} href={result.href} onClick={onClose} className="flex items-center justify-between gap-4 rounded-xl px-3 py-2.5 transition hover:bg-violet-50 focus:outline-none focus:ring-2 focus:ring-violet-400"><span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-700">{result.title}</span>{result.subtitle && <span className="block truncate text-xs text-slate-400">{result.subtitle}</span>}</span><span className="text-xs text-violet-500">打开</span></Link>)}</div></section>)}</div>}
        </div>
      </div>
    </Modal>
  );
}
