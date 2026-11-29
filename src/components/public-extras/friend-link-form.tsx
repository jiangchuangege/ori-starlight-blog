"use client";

import { FormEvent, useState } from "react";
import { CheckCircle2, Link2, Send } from "lucide-react";
import { ensureApiSuccess } from "./utils";

const initialForm = { name: "", url: "", avatar: "", description: "", category: "friends", email: "" };

export function FriendLinkForm({ categories }: { categories: string[] }) {
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const options = [...new Set(["friends", "tech", "life", ...categories])];

  const update = (key: keyof typeof initialForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (status) setStatus(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    if (!form.name.trim() || !form.url.trim() || !form.email.trim()) {
      setStatus({ ok: false, message: "请填写站点名称、有效链接和联系邮箱。" });
      return;
    }
    setSubmitting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/v1/public/resources/friend-links", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          url: form.url.trim(),
          avatar: form.avatar.trim(),
          description: form.description.trim(),
          category: form.category,
          email: form.email.trim(),
        }),
      });
      await ensureApiSuccess(response);
      setForm(initialForm);
      setStatus({ ok: true, message: "申请已送达！审核通过后会出现在友人帐中，请留意邮箱。" });
    } catch (error) {
      setStatus({ ok: false, message: error instanceof Error ? error.message : "网络异常，请稍后重试。" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass-panel rounded-[28px] p-6 md:p-8" aria-label="友情链接申请表单">
      <div className="mb-6 flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-400/10 text-violet-200"><Link2 size={20} /></span>
        <div><h2 className="font-display text-xl">交换一束星光</h2><p className="mt-1 text-xs leading-5 text-white/40">填写真实站点信息。提交后进入审核，不会立刻公开展示。</p></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs text-white/60">站点名称 *<input className="form-field mt-2" value={form.name} onChange={(event) => update("name", event.target.value)} required maxLength={60} placeholder="你的岛屿名字" autoComplete="organization" /></label>
        <label className="text-xs text-white/60">站点链接 *<input className="form-field mt-2" type="url" value={form.url} onChange={(event) => update("url", event.target.value)} required maxLength={300} placeholder="https://example.com" autoComplete="url" /></label>
        <label className="text-xs text-white/60">头像地址<input className="form-field mt-2" type="url" value={form.avatar} onChange={(event) => update("avatar", event.target.value)} maxLength={500} placeholder="https://example.com/avatar.jpg" /></label>
        <label className="text-xs text-white/60">联系邮箱 *<input className="form-field mt-2" type="email" value={form.email} onChange={(event) => update("email", event.target.value)} required maxLength={120} placeholder="仅用于审核沟通，不会公开" autoComplete="email" /></label>
        <label className="text-xs text-white/60 sm:col-span-2">站点分类<select className="form-field mt-2 bg-[#171a35]" value={form.category} onChange={(event) => update("category", event.target.value)}>{options.map((category) => <option key={category} value={category}>{({ friends: "友人帐", tech: "技术与创造", life: "生活与灵感" } as Record<string, string>)[category] || category}</option>)}</select></label>
        <label className="text-xs text-white/60 sm:col-span-2">一句介绍<textarea className="form-field mt-2 min-h-24 resize-y" value={form.description} onChange={(event) => update("description", event.target.value)} maxLength={300} placeholder="告诉我们，你的站点收藏着什么…" /></label>
      </div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-5 text-white/35">建议先添加本站友链；原创、稳定、友善的站点更容易通过。</p>
        <button className="anime-button shrink-0 !px-5 !py-2.5 !text-xs" disabled={submitting}><Send size={14} />{submitting ? "正在投递…" : "提交友链申请"}</button>
      </div>
      {status && <p className={`mt-4 flex items-start gap-2 rounded-xl px-4 py-3 text-xs leading-5 ${status.ok ? "bg-emerald-400/10 text-emerald-200" : "bg-rose-400/10 text-rose-200"}`} role={status.ok ? "status" : "alert"}>{status.ok && <CheckCircle2 className="mt-0.5 shrink-0" size={14} />}{status.message}</p>}
    </form>
  );
}
