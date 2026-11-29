"use client";

import { FormEvent, useState } from "react";
import { Check, CheckCircle2, Copy, Mail, Rss, Send } from "lucide-react";
import { ensureApiSuccess } from "./utils";

export function SubscribeForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setStatus({ ok: false, message: "请填写一个可以接收确认邮件的有效邮箱。" });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/v1/public/resources/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email: value }),
      });
      await ensureApiSuccess(response);
      setStatus({ ok: true, message: "订阅申请已提交。请前往邮箱完成确认；如果没有看到邮件，也请检查垃圾邮件文件夹。" });
      setEmail("");
    } catch (error) {
      setStatus({ ok: false, message: error instanceof Error ? error.message : "订阅失败，请检查网络后重试。" });
    } finally {
      setSubmitting(false);
    }
  };

  const copyFeed = async () => {
    try {
      await navigator.clipboard.writeText(new URL("/rss.xml", window.location.origin).href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return <div className="space-y-6">
    <section className="glass-panel rounded-[28px] p-6 md:p-8" aria-labelledby="email-subscribe">
      <div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-violet-400/10 text-violet-200"><Mail size={22} /></span><div><p className="eyebrow !mb-1">A letter, occasionally</p><h2 id="email-subscribe" className="font-display text-2xl">让新故事抵达你的信箱</h2><p className="mt-2 text-xs leading-6 text-white/40">只在有值得分享的新内容时寄信，不发送广告，也不会把邮箱用于其他用途。</p></div></div>
      <form onSubmit={submit} className="mt-7" noValidate>
        <label htmlFor="subscribe-email" className="text-xs text-white/60">你的邮箱地址</label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row"><input id="subscribe-email" type="email" className="form-field flex-1" value={email} onChange={(event) => { setEmail(event.target.value); setStatus(null); }} placeholder="you@example.com" autoComplete="email" required maxLength={160} disabled={submitting} /><button className="anime-button shrink-0 !px-6 !py-3 !text-xs" disabled={submitting}><Send size={14} />{submitting ? "正在订阅…" : "订阅星屿来信"}</button></div>
        {status && <p className={`mt-4 flex items-start gap-2 rounded-xl px-4 py-3 text-xs leading-6 ${status.ok ? "bg-emerald-400/10 text-emerald-200" : "bg-rose-400/10 text-rose-200"}`} role={status.ok ? "status" : "alert"} aria-live="polite">{status.ok && <CheckCircle2 className="mt-1 shrink-0" size={14} />}{status.message}</p>}
        <p className="mt-4 text-[10px] leading-5 text-white/30">提交即表示你同意按照<a href="/privacy" className="mx-1 text-violet-300/70 underline underline-offset-2">隐私政策</a>处理订阅邮箱。你会先收到确认邮件，确认后才开始接收更新。</p>
      </form>
    </section>

    <section className="glass-panel rounded-[28px] p-6 md:p-8" aria-labelledby="feed-subscribe">
      <div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-orange-300/10 text-orange-200"><Rss size={22} /></span><div><p className="eyebrow !mb-1">No algorithm required</p><h2 id="feed-subscribe" className="font-display text-2xl">也可以订阅 RSS</h2><p className="mt-2 text-xs leading-6 text-white/40">把 Feed 地址加入你喜欢的阅读器，文章更新会按时间安静出现，不需要注册或留下邮箱。</p></div></div>
      <div className="mt-6 flex flex-wrap gap-3"><a href="/rss.xml" target="_blank" rel="noopener noreferrer" className="anime-button !px-5 !py-2.5 !text-xs"><Rss size={14} />打开 RSS Feed</a><a href="/atom.xml" target="_blank" rel="noopener noreferrer" className="ghost-button !px-5 !py-2.5 !text-xs">Atom Feed</a><button type="button" onClick={copyFeed} className="ghost-button !px-5 !py-2.5 !text-xs" aria-live="polite">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "RSS 地址已复制" : "复制 RSS 地址"}</button></div>
    </section>
  </div>;
}
