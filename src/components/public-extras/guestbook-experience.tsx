"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { CornerDownRight, Mail, MessageCircle, Reply, Send, ShieldCheck } from "lucide-react";
import { ensureApiSuccess, formatDate } from "./utils";

export type GuestbookMessage = {
  id: string;
  parentId: string | null;
  nickname: string;
  content: string;
  createdAt: string;
  children: GuestbookMessage[];
};

const sensitivePattern = /(赌场|博彩|诈骗|代开发票|色情|暴力恐怖|恶意链接|病毒下载)/i;

function MessageItem({ message, depth, onReply }: { message: GuestbookMessage; depth: number; onReply: (message: GuestbookMessage) => void }) {
  return (
    <li className={depth ? "ml-4 mt-5 border-l border-violet-300/15 pl-4 sm:ml-10 sm:pl-5" : "border-b border-white/[.07] py-6 first:pt-0 last:border-0 last:pb-0"}>
      <article>
        <div className="flex gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-gradient-to-br from-violet-400/25 to-cyan-300/15 font-display text-sm text-cyan-100" aria-hidden="true">{message.nickname.slice(0, 1).toUpperCase()}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h3 className="text-xs font-medium text-white/80">{message.nickname}</h3><time className="text-[10px] text-white/25" dateTime={message.createdAt}>{formatDate(message.createdAt, true)}</time>{depth > 0 && <span className="badge !py-0.5 !text-[9px]">回复</span>}</div>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-white/60">{message.content}</p>
            <button type="button" onClick={() => onReply(message)} className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-white/30 transition hover:text-cyan-200"><Reply size={12} />回应这段话</button>
          </div>
        </div>
        {message.children.length > 0 && <ol>{message.children.map((child) => <MessageItem key={child.id} message={child} depth={depth + 1} onReply={onReply} />)}</ol>}
      </article>
    </li>
  );
}

export function GuestbookExperience({ messages, total }: { messages: GuestbookMessage[]; total: number }) {
  const [form, setForm] = useState({ nickname: "", email: "", content: "" });
  const [replyTo, setReplyTo] = useState<GuestbookMessage | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [trap, setTrap] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("ori-guestbook-profile") || "{}") as { nickname?: string; email?: string };
      setForm((current) => ({ ...current, nickname: saved.nickname || "", email: saved.email || "" }));
    } catch {}
  }, []);

  const chooseReply = (message: GuestbookMessage) => {
    setReplyTo(message);
    setStatus(null);
    document.getElementById("guestbook-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => textareaRef.current?.focus(), 350);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || trap) return;
    const nickname = form.nickname.trim();
    const email = form.email.trim();
    const content = form.content.trim();
    if (!nickname || !/^\S+@\S+\.\S+$/.test(email) || content.length < 2) {
      setStatus({ ok: false, message: "请填写昵称、有效邮箱，以及至少 2 个字的留言。" });
      return;
    }
    if (sensitivePattern.test(content)) {
      setStatus({ ok: false, message: "留言可能包含敏感内容，请调整措辞后再提交。" });
      return;
    }
    const now = Date.now();
    const lastAt = Number(localStorage.getItem("ori-guestbook-last-at") || 0);
    if (now - lastAt < 60_000) {
      setStatus({ ok: false, message: `投递有点快，请约 ${Math.ceil((60_000 - (now - lastAt)) / 1000)} 秒后再试。` });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/v1/public/resources/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ nickname, email, content, parentId: replyTo?.id || null }),
      });
      await ensureApiSuccess(response);
      localStorage.setItem("ori-guestbook-profile", JSON.stringify({ nickname, email }));
      localStorage.setItem("ori-guestbook-last-at", String(now));
      setForm((current) => ({ ...current, content: "" }));
      setReplyTo(null);
      setStatus({ ok: true, message: "留言已送达，审核通过后会出现在这里。谢谢你认真写下的回声。" });
    } catch (error) {
      const fallback = error instanceof Error ? error.message : "网络异常，请稍后重试。";
      setStatus({ ok: false, message: fallback });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[.85fr_1.15fr]">
      <section id="guestbook-form" className="glass-panel rounded-[28px] p-6 md:p-7 lg:sticky lg:top-24" aria-labelledby="guestbook-compose-title">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-400/10 text-violet-200"><Mail size={18} /></span><div><p className="eyebrow !mb-1">Leave an echo</p><h2 id="guestbook-compose-title" className="font-display text-xl">写下一封岛上来信</h2></div></div>
        <form onSubmit={submit} className="mt-6">
          <input value={trap} onChange={(event) => setTrap(event.target.value)} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          {replyTo && <div className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-violet-400/10 px-3 py-2.5 text-xs text-violet-200"><span className="flex min-w-0 items-center gap-1.5"><CornerDownRight size={13} className="shrink-0" /><span className="truncate">回复 {replyTo.nickname}</span></span><button type="button" className="shrink-0 text-white/40 hover:text-white" onClick={() => setReplyTo(null)}>取消</button></div>}
          <label className="text-xs text-white/55">想说的话 *<textarea ref={textareaRef} value={form.content} onChange={(event) => { setForm((current) => ({ ...current, content: event.target.value })); setStatus(null); }} className="form-field mt-2 min-h-36 resize-y leading-6" required minLength={2} maxLength={2000} placeholder="一声问候、一段故事，或只是路过时留下的脚印…" /></label>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <label className="text-xs text-white/55">昵称 *<input value={form.nickname} onChange={(event) => setForm((current) => ({ ...current, nickname: event.target.value }))} className="form-field mt-2" required maxLength={30} placeholder="如何称呼你" autoComplete="nickname" /></label>
            <label className="text-xs text-white/55">邮箱 *<input value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="form-field mt-2" required type="email" maxLength={120} placeholder="不会公开显示" autoComplete="email" /></label>
          </div>
          <div className="mt-5 flex items-center justify-between gap-3"><span className="flex items-start gap-1.5 text-[10px] leading-5 text-white/30"><ShieldCheck size={13} className="mt-0.5 shrink-0" />先审后发 · 敏感词过滤<br />每分钟最多投递一次</span><button className="anime-button shrink-0 !px-5 !py-2.5 !text-xs" disabled={submitting}><Send size={14} />{submitting ? "投递中…" : "寄出留言"}</button></div>
          {status && <p className={`mt-4 rounded-xl px-4 py-3 text-xs leading-5 ${status.ok ? "bg-emerald-400/10 text-emerald-200" : "bg-rose-400/10 text-rose-200"}`} role={status.ok ? "status" : "alert"} aria-live="polite">{status.message}</p>}
          <p className="mt-4 text-[10px] leading-5 text-white/25">昵称与邮箱仅保存在当前浏览器，方便下次留言。邮箱用于审核联系，不会在页面展示。</p>
        </form>
      </section>

      <section className="glass-panel min-w-0 rounded-[28px] p-6 md:p-8" aria-labelledby="guestbook-list-title">
        <div className="mb-5 flex items-center justify-between"><div><p className="eyebrow !mb-1">Voices of travelers</p><h2 id="guestbook-list-title" className="font-display text-xl">旅人的回声</h2></div><span className="badge"><MessageCircle size={11} className="mr-1.5" />{total} 条主留言</span></div>
        {messages.length ? <ol>{messages.map((message) => <MessageItem key={message.id} message={message} depth={0} onReply={chooseReply} />)}</ol> : <div className="rounded-2xl border border-dashed border-white/10 px-6 py-16 text-center"><MessageCircle className="mx-auto text-violet-300/40" size={30} /><h3 className="mt-4 font-display text-lg text-white/70">这里还很安静</h3><p className="mt-2 text-xs leading-6 text-white/35">成为第一个留下回声的人吧。审核通过后，你的文字会在这里发光。</p></div>}
      </section>
    </div>
  );
}
