"use client";

import { CornerDownRight, MessageCircle, Reply, Send, ShieldCheck } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Pagination } from "./pagination";

type Comment = { id: string; postId: string; parentId?: string | null; nickname: string; content: string; website?: string | null; status: string; createdAt: string; children?: Comment[] };

function CommentItem({ comment, onReply, depth = 0 }: { comment: Comment; onReply: (comment: Comment) => void; depth?: number }) {
  return <div className={`${depth ? "ml-5 mt-4 border-l border-violet-300/15 pl-4 md:ml-10" : "border-b border-white/5 py-6"}`}><div className="flex gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-400/30 to-cyan-300/20 text-xs font-semibold text-cyan-100">{comment.nickname.slice(0, 1).toUpperCase()}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><strong className="text-xs font-medium">{comment.nickname}</strong><time className="text-[10px] opacity-30">{new Date(comment.createdAt).toLocaleString("zh-CN")}</time>{comment.status === "pending" && <span className="rounded bg-amber-300/10 px-2 py-0.5 text-[9px] text-amber-200">审核中</span>}</div><p className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 opacity-65">{comment.content}</p>{depth < 3 && <button onClick={() => onReply(comment)} className="mt-2 flex items-center gap-1 text-[10px] opacity-35 hover:text-cyan-300 hover:opacity-100"><Reply size={11} />回复</button>}</div></div>{comment.children?.map((child) => <CommentItem key={child.id} comment={child} onReply={onReply} depth={depth + 1} />)}</div>;
}

export function Comments({ postId }: { postId: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [form, setForm] = useState({ nickname: "", email: "", website: "", content: "" });
  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [trap, setTrap] = useState("");

  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem("ori-commenter") || "{}"); setForm((current) => ({ ...current, nickname: saved.nickname || "", email: saved.email || "", website: saved.website || "" })); } catch {} }, []);
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch(`/api/v1/comments?postId=${postId}&page=${page}&sort=${sort}`); const body = await response.json(); if (!response.ok) throw new Error(body.message); const items = body.data?.items || body.data || []; setComments(items); setPages(body.pagination?.totalPages || 1); } catch { setStatus("评论加载失败，请稍后刷新重试"); } finally { setLoading(false); }
  }, [postId, page, sort]);
  useEffect(() => { load(); }, [load]);
  const tree = useMemo(() => {
    const map = new Map(comments.map((comment) => [comment.id, { ...comment, children: [] as Comment[] }]));
    const roots: Comment[] = [];
    map.forEach((comment) => { if (comment.parentId && map.has(comment.parentId)) map.get(comment.parentId)!.children!.push(comment); else roots.push(comment); });
    return roots;
  }, [comments]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (trap || submitting) return;
    if (!form.nickname.trim() || !/^\S+@\S+\.\S+$/.test(form.email) || form.content.trim().length < 2) { setStatus("请填写昵称、有效邮箱和至少 2 个字的评论"); return; }
    const fingerprint = `${postId}:${form.email}:${form.content.trim()}`;
    if (sessionStorage.getItem("ori-last-comment") === fingerprint) { setStatus("这条评论刚刚已经提交，请勿重复发送"); return; }
    setSubmitting(true); setStatus("");
    try {
      const response = await fetch("/api/v1/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, postId, parentId: replyTo?.id || null }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "提交失败");
      localStorage.setItem("ori-commenter", JSON.stringify({ nickname: form.nickname, email: form.email, website: form.website }));
      sessionStorage.setItem("ori-last-comment", fingerprint);
      setForm((current) => ({ ...current, content: "" })); setReplyTo(null); setStatus("评论已送达，通过审核后会出现在这里。感谢你的认真表达。");
    } catch (reason) { setStatus(reason instanceof Error ? reason.message : "网络异常，请稍后重试"); } finally { setSubmitting(false); }
  };

  return <section id="comments" className="article-paper glass-panel mt-8 rounded-[28px] p-6 md:p-9"><div className="mb-5 flex items-center justify-between"><h2 className="flex items-center gap-2 font-display text-xl"><MessageCircle size={20} className="text-violet-400" />评论与回声</h2><select value={sort} onChange={(event) => setSort(event.target.value)} className="rounded-lg border border-current/10 bg-transparent px-2 py-1 text-[11px]" aria-label="评论排序"><option value="newest">最新</option><option value="oldest">最早</option></select></div>
    <form onSubmit={submit} className="rounded-2xl border border-current/10 bg-current/[.025] p-4"><input value={trap} onChange={(e) => setTrap(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />{replyTo && <div className="mb-3 flex items-center justify-between rounded-lg bg-violet-400/10 px-3 py-2 text-xs text-violet-500"><span className="flex items-center gap-1"><CornerDownRight size={13} />回复 {replyTo.nickname}</span><button type="button" onClick={() => setReplyTo(null)}>取消</button></div>}<textarea value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value.slice(0, 2000) }))} placeholder="友善交流，让每一种想法都被温柔对待…" className="min-h-28 w-full resize-y rounded-xl border border-current/10 bg-transparent p-3 text-sm outline-none placeholder:opacity-35 focus:border-violet-400/50" required minLength={2} maxLength={2000} /><div className="mt-3 grid gap-2 sm:grid-cols-3"><input value={form.nickname} onChange={(e) => setForm({ ...form, nickname: e.target.value })} placeholder="昵称 *" maxLength={30} required className="rounded-lg border border-current/10 bg-transparent px-3 py-2 text-xs outline-none" /><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="邮箱（不会公开）*" type="email" required className="rounded-lg border border-current/10 bg-transparent px-3 py-2 text-xs outline-none" /><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="个人主页（可选）" type="url" className="rounded-lg border border-current/10 bg-transparent px-3 py-2 text-xs outline-none" /></div><div className="mt-3 flex items-center justify-between gap-3"><span className="flex items-center gap-1 text-[10px] opacity-40"><ShieldCheck size={12} />先审后发 · 敏感词过滤 · 频率限制</span><button disabled={submitting} className="anime-button !px-5 !py-2 !text-xs"><Send size={13} />{submitting ? "发送中…" : "发送回声"}</button></div>{status && <p className="mt-3 text-xs text-violet-400" role="status">{status}</p>}</form>
    <div className="mt-3">{loading ? [1, 2].map((item) => <div key={item} className="skeleton my-5 h-20 rounded-2xl" />) : tree.length ? tree.map((comment) => <CommentItem key={comment.id} comment={comment} onReply={setReplyTo} />) : <div className="py-12 text-center text-xs opacity-40">还没有回声。坐在这里，等你说第一句话。</div>}</div><Pagination page={page} totalPages={pages} onChange={setPage} />
  </section>;
}
