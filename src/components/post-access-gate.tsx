"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { KeyRound, LoaderCircle, LockKeyhole } from "lucide-react";

export function PostAccessGate({ postId, title, loginOnly = false, nextPath }: { postId: string; title: string; loginOnly?: boolean; nextPath?: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError("");
    try {
      const response = await fetch(`/api/v1/posts/${postId}/access`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const body = await response.json() as { message?: string };
      if (!response.ok) throw new Error(body.message || "解锁失败");
      window.location.reload();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "解锁失败，请重试"); setLoading(false); }
  }
  if (loginOnly) return <div className="glass-panel mx-auto max-w-2xl rounded-[28px] p-10 text-center"><LockKeyhole className="mx-auto text-violet-300" size={32} /><h2 className="mt-5 font-display text-2xl">登录后继续阅读</h2><p className="mt-3 text-sm leading-7 text-white/45">《{title}》仅向已登录用户开放。登录后还可收藏文章并同步阅读历史。</p><Link href={`/login?next=${encodeURIComponent(nextPath || "/")}`} className="primary-button mt-6 inline-flex">前往登录</Link></div>;
  return <div className="glass-panel mx-auto max-w-2xl rounded-[28px] p-10 text-center"><KeyRound className="mx-auto text-violet-300" size={32} /><h2 className="mt-5 font-display text-2xl">这篇文章受密码保护</h2><p className="mt-3 text-sm text-white/45">输入作者提供的访问密码，解锁《{title}》正文与附件。</p><form onSubmit={submit} className="mx-auto mt-6 flex max-w-md gap-2"><label className="sr-only" htmlFor="post-password">文章访问密码</label><input id="post-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required maxLength={128} className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm outline-none focus:border-violet-300" placeholder="访问密码" /><button disabled={loading || !password} className="primary-button !px-5 disabled:opacity-50">{loading ? <LoaderCircle size={16} className="animate-spin" /> : "解锁"}</button></form>{error && <p className="mt-4 text-sm text-rose-300" role="alert">{error}</p>}<p className="mt-5 text-xs text-white/30">解锁状态仅在当前浏览器保留 2 小时，密码不会写入本地存储。</p></div>;
}
