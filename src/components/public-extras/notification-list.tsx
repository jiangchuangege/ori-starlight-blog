"use client";

import { useEffect, useMemo, useState } from "react";
import { Bell, Check, CheckCheck, Info, Megaphone, ShieldAlert, Sparkles } from "lucide-react";
import { formatDate } from "./utils";

export type PublicNotification = { id: string; title: string; content: string; type: string; createdAt: string };
const storageKey = "ori-read-public-notifications";

export function NotificationList({ items }: { items: PublicNotification[] }) {
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(saved)) setReadIds(new Set(saved.filter((id): id is string => typeof id === "string")));
    } catch {}
    setReady(true);
  }, []);

  const unread = useMemo(() => items.filter((item) => !readIds.has(item.id)).length, [items, readIds]);
  const persist = (next: Set<string>) => {
    setReadIds(next);
    try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch {}
  };
  const markRead = (id: string) => persist(new Set([...readIds, id]));
  const markAll = () => persist(new Set([...readIds, ...items.map((item) => item.id)]));

  return <section className="glass-panel rounded-[28px] p-5 md:p-8" aria-labelledby="notification-title">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[.07] pb-5"><div><p className="eyebrow !mb-1">Public dispatches</p><h2 id="notification-title" className="font-display text-xl">站点广播</h2></div><div className="flex items-center gap-3"><span className="badge" aria-live="polite">{ready ? `${unread} 条未读` : "读取已读状态…"}</span>{items.length > 0 && <button type="button" onClick={markAll} disabled={!ready || unread === 0} className="ghost-button !px-3 !py-2 !text-[10px]"><CheckCheck size={13} />本页全部已读</button>}</div></div>
    {items.length ? <ol className="divide-y divide-white/[.06]">{items.map((item) => {
      const read = ready && readIds.has(item.id);
      const Icon = item.type === "announcement" ? Megaphone : item.type === "warning" ? ShieldAlert : item.type === "update" ? Sparkles : item.type === "system" ? Info : Bell;
      return <li key={item.id}><article className={`relative flex gap-4 py-6 transition ${read ? "opacity-50" : ""}`} aria-label={`${item.title}${read ? "，已读" : "，未读"}`}>
        <span className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl ${read ? "bg-white/5 text-white/35" : "bg-violet-400/10 text-violet-200"}`}><Icon size={17} />{!read && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-cyan-300 ring-2 ring-[#15182f]" aria-hidden="true" />}</span>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="text-sm font-medium text-white/85">{item.title}</h3><time className="text-[10px] text-white/25" dateTime={item.createdAt}>{formatDate(item.createdAt, true)}</time></div><p className="mt-3 whitespace-pre-wrap break-words text-xs leading-6 text-white/50">{item.content}</p><div className="mt-3">{read ? <span className="inline-flex items-center gap-1 text-[10px] text-emerald-200/50"><Check size={11} />已在当前设备读过</span> : <button type="button" onClick={() => markRead(item.id)} disabled={!ready} className="inline-flex items-center gap-1 text-[10px] text-violet-300/70 transition hover:text-violet-200"><Check size={11} />标为已读</button>}</div></div>
      </article></li>;
    })}</ol> : <div className="px-6 py-16 text-center"><Bell className="mx-auto text-violet-300/35" size={30} /><h3 className="mt-4 font-display text-lg text-white/70">此刻没有新的广播</h3><p className="mt-3 text-xs leading-6 text-white/35">公开系统通知会出现在这里。去看一篇故事，或到留言板说声你好。</p></div>}
    <p className="mt-3 border-t border-white/[.06] pt-5 text-[10px] leading-5 text-white/25">已读状态仅保存在当前浏览器的 localStorage 中，不会上传，也不会同步到其他设备。清除浏览器数据后会重新显示为未读。</p>
  </section>;
}
