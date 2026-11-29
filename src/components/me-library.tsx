"use client";

import { Clock3, ExternalLink, LoaderCircle, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export type MeItem = {
  id: string;
  at: string;
  post: { id: string; title: string; slug: string; excerpt: string; cover: string | null; readingTime: number; visibility: string; category: { name: string } | null };
};

export function MeLibrary({ mode, items }: { mode: "favorites" | "history"; items: MeItem[] }) {
  const [rows, setRows] = useState(items);
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const removeOne = async (item: MeItem) => {
    setPending(item.id); setError(""); setMessage("");
    try {
      const response = mode === "favorites"
        ? await fetch(`/api/v1/posts/${item.post.id}/favorite`, { method: "DELETE" })
        : await fetch(`/api/v1/me/history?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "操作失败");
      setRows((current) => current.filter((row) => row.id !== item.id));
      setMessage(mode === "favorites" ? "已取消收藏" : "已删除这条阅读记录");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作失败，请稍后重试");
    } finally { setPending(""); }
  };

  const clearHistory = async () => {
    if (!window.confirm("确认清空全部阅读历史？此操作不可撤销。")) return;
    setPending("all"); setError(""); setMessage("");
    try {
      const response = await fetch("/api/v1/me/history", { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message || "清空失败");
      setRows([]); setMessage("阅读历史已清空");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "清空失败，请稍后重试");
    } finally { setPending(""); }
  };

  return <div className="space-y-4">
    {message && <p role="status" className="rounded-xl bg-emerald-400/10 px-4 py-3 text-xs text-emerald-200">{message}</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-400/10 px-4 py-3 text-xs text-rose-200">{error}</p>}
    {mode === "history" && rows.length > 0 && <div className="flex justify-end"><button onClick={clearHistory} disabled={pending === "all"} className="ghost-button !px-4 !py-2 !text-xs disabled:opacity-50">{pending === "all" ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />}清空阅读历史</button></div>}
    {rows.length === 0 ? <div className="glass-panel rounded-2xl p-10 text-center"><p className="font-display text-lg">{mode === "favorites" ? "还没有收藏任何文章" : "还没有阅读记录"}</p><p className="mt-2 text-xs text-white/40">{mode === "favorites" ? "在文章底部点击“收藏”，喜欢的文字就会留在这里。" : "登录后阅读文章，足迹会自动记录在这里。"}</p><Link href="/archive" className="ghost-button mt-5 inline-flex !px-4 !py-2 !text-xs">去归档逛逛</Link></div> : <ul className="space-y-3">{rows.map((item) => <li key={item.id} className="glass-panel flex flex-wrap items-center gap-4 rounded-2xl p-4">
      <div className="min-w-0 flex-1">
        <Link href={`/posts/${item.post.slug}`} className="block truncate font-display text-base hover:text-violet-300">{item.post.title}</Link>
        <p className="mt-1 line-clamp-1 text-[11px] text-white/35">{item.post.excerpt}</p>
        <p className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-white/25">
          <span>{item.post.category?.name || "未分类"}</span>
          <span className="flex items-center gap-1"><Clock3 size={10} />{item.post.readingTime} 分钟</span>
          <span>{mode === "favorites" ? "收藏于" : "阅读于"} {new Date(item.at).toLocaleString("zh-CN")}</span>
          {item.post.visibility !== "public" && <span className="rounded-full bg-amber-300/10 px-2 py-0.5 text-amber-200">{item.post.visibility === "password" ? "密码访问" : "登录可见"}</span>}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Link href={`/posts/${item.post.slug}`} className="ghost-button !px-3 !py-2 !text-xs" aria-label={`阅读 ${item.post.title}`}><ExternalLink size={13} />阅读</Link>
        <button onClick={() => removeOne(item)} disabled={pending === item.id} className="ghost-button !px-3 !py-2 !text-xs disabled:opacity-50" aria-label={mode === "favorites" ? `取消收藏 ${item.post.title}` : `删除 ${item.post.title} 的阅读记录`}>{pending === item.id ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />}{mode === "favorites" ? "取消收藏" : "删除"}</button>
      </div>
    </li>)}</ul>}
  </div>;
}
