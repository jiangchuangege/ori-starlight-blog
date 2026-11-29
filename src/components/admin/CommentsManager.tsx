"use client";

import { AlertTriangle, Check, ExternalLink, Mail, MessageSquareReply, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, normalizeList, Pagination, queryString } from "./api";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, StatusBadge, Textarea, useToast } from "./ui";
import { cx, errorMessage, formatDate } from "./utils";

interface CommentRow {
  id: string; postId: string; parentId?: string; nickname: string; email: string; website?: string;
  content: string; status: string; ip?: string; userAgent?: string; createdAt: string;
  post?: { id: string; title: string; slug: string };
}
interface Me { username: string; email: string }
type BatchAction = "approved" | "rejected" | "delete" | null;
const sensitivePattern = /(赌场|博彩|诈骗|代开发票|色情|暴力恐怖|恶意链接|病毒下载)/i;

export function CommentsManager() {
  const params = useSearchParams();
  const [items, setItems] = useState<CommentRow[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 15, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(params.get("search") || "");
  const [search, setSearch] = useState(params.get("search") || "");
  const [status, setStatus] = useState(params.get("status") || "");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<CommentRow | null>(null);
  const [reply, setReply] = useState("");
  const [replying, setReplying] = useState(false);
  const [me, setMe] = useState<Me>({ username: "站点管理员", email: "admin@localhost" });
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const [batchAction, setBatchAction] = useState<BatchAction>(null);
  const [processing, setProcessing] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await api<unknown>(`/comments${queryString({ page, pageSize: 15, search, status, sort: "latest" })}`);
      const list = normalizeList<CommentRow>(response.data); setItems(list); setSelected(new Set());
      if (response.pagination) setPagination(response.pagination); else setPagination({ page, pageSize: 15, total: list.length, totalPages: 1 });
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, [page, search, status]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void api<Me>("/auth/me").then((response) => { if (response.data) setMe(response.data); }).catch(() => undefined); }, []);

  const ids = useMemo(() => Array.from(selected), [selected]);
  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));
  function toggle(id: string) { setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  async function moderate(comment: CommentRow, nextStatus: "approved" | "rejected") {
    try { await api(`/comments/${comment.id}`, { method: "PATCH", body: JSON.stringify({ status: nextStatus }) }); toast(nextStatus === "approved" ? "评论已通过" : "评论已拒绝"); await load(); }
    catch (reason) { toast(errorMessage(reason), "error"); }
  }
  async function submitReply(event: FormEvent) {
    event.preventDefault();
    if (!replyTo || !reply.trim()) return;
    setReplying(true);
    try {
      await api("/comments", { method: "POST", body: JSON.stringify({ postId: replyTo.postId, parentId: replyTo.id, nickname: me.username, email: me.email, content: reply.trim(), status: "approved" }) });
      toast("回复已发布"); setReplyTo(null); setReply(""); await load();
    } catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setReplying(false); }
  }
  async function executeBatch() {
    if (!batchAction || !selected.size) return;
    setProcessing(true);
    try {
      await Promise.all(ids.map((id) => api(`/comments/${id}`, batchAction === "delete" ? { method: "DELETE" } : { method: "PATCH", body: JSON.stringify({ status: batchAction }) })));
      toast(batchAction === "delete" ? "所选评论已删除" : "批量审核已完成"); setBatchAction(null); await load();
    } catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setProcessing(false); }
  }
  async function remove() {
    if (!deleteIds.length) return;
    setProcessing(true);
    try { await Promise.all(deleteIds.map((id) => api(`/comments/${id}`, { method: "DELETE" }))); toast("评论已删除"); setDeleteIds([]); await load(); }
    catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setProcessing(false); }
  }

  return (
    <>
      <PageHeader title="评论管理" description="倾听读者回响，维护友善、有价值的讨论。" />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center"><SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder="搜索评论、昵称或邮箱" className="w-full lg:max-w-sm" /><Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="lg:w-36" aria-label="筛选评论状态"><option value="">全部状态</option><option value="pending">待审核</option><option value="approved">已通过</option><option value="rejected">已拒绝</option></Select><Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button>{selected.size > 0 && <div className="flex flex-wrap gap-2 lg:ml-auto"><Badge tone="violet">已选 {selected.size}</Badge><Button size="sm" variant="secondary" onClick={() => setBatchAction("approved")}><Check className="h-3.5 w-3.5" />通过</Button><Button size="sm" variant="secondary" onClick={() => setBatchAction("rejected")}><X className="h-3.5 w-3.5" />拒绝</Button><Button size="sm" variant="danger" onClick={() => setBatchAction("delete")}><Trash2 className="h-3.5 w-3.5" />删除</Button></div>}</div>
        {loading ? <LoadingState rows={7} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? <EmptyState title="没有找到评论" description={search || status ? "试试清除搜索词或切换审核状态。" : "读者的第一条评论会出现在这里。"} /> : <>
          <div className="divide-y divide-slate-100"><div className="hidden items-center gap-3 bg-slate-50 px-5 py-3 text-xs text-slate-400 md:flex"><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)))} className="h-4 w-4 accent-violet-600" aria-label="选择当前页全部评论" /><span>勾选评论可进行批量审核</span></div>{items.map((comment) => {
            const sensitive = sensitivePattern.test(comment.content);
            return <article key={comment.id} className={cx("p-4 transition hover:bg-slate-50/60 sm:px-5", selected.has(comment.id) && "bg-violet-50/30", sensitive && "border-l-2 border-l-amber-400")}><div className="flex items-start gap-3"><input type="checkbox" checked={selected.has(comment.id)} onChange={() => toggle(comment.id)} className="mt-2 h-4 w-4 shrink-0 accent-violet-600" aria-label={`选择 ${comment.nickname} 的评论`} /><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-violet-100 text-sm font-semibold text-violet-600">{comment.nickname.slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="text-sm font-semibold text-slate-800">{comment.nickname}</span><StatusBadge status={comment.status} />{comment.parentId && <Badge tone="blue">回复</Badge>}<span className="text-xs text-slate-400">{formatDate(comment.createdAt)}</span></div><div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-400"><span className="flex items-center gap-1"><Mail className="h-3 w-3" />{comment.email}</span>{comment.ip && <span>IP: {comment.ip}</span>}{comment.website && <a href={comment.website} target="_blank" rel="noreferrer" className="text-violet-500 hover:underline">访问主页</a>}</div><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{comment.content}</p>{sensitive && <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-700" role="alert"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>敏感内容提示：系统检测到可能存在风险的词语，请人工核实后再审核。</span></div>}<div className="mt-3 flex items-center gap-1 text-xs text-slate-400"><span>来源：</span>{comment.post ? <><Link href={`/admin/posts/${comment.post.id}`} className="truncate font-medium text-slate-500 hover:text-violet-600">{comment.post.title}</Link><Link href={`/posts/${comment.post.slug}`} target="_blank" title="查看来源文章" aria-label={`查看来源文章 ${comment.post.title}`}><ExternalLink className="h-3.5 w-3.5 hover:text-violet-600" /></Link></> : <span>文章已删除</span>}</div><div className="mt-3 flex flex-wrap gap-1.5">{comment.status !== "approved" && <Button size="sm" variant="ghost" className="text-emerald-600 hover:bg-emerald-50" onClick={() => void moderate(comment, "approved")}><Check className="h-3.5 w-3.5" />通过</Button>}{comment.status !== "rejected" && <Button size="sm" variant="ghost" className="text-amber-600 hover:bg-amber-50" onClick={() => void moderate(comment, "rejected")}><X className="h-3.5 w-3.5" />拒绝</Button>}<Button size="sm" variant="ghost" onClick={() => { setReplyTo(comment); setReply(""); }}><MessageSquareReply className="h-3.5 w-3.5" />回复</Button><Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => setDeleteIds([comment.id])}><Trash2 className="h-3.5 w-3.5" />删除</Button></div></div></div></article>;
          })}</div><PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} />
        </>}
      </Card>
      <Modal open={!!replyTo} onClose={() => setReplyTo(null)} title={`回复 ${replyTo?.nickname || "访客"}`} description="回复将以当前登录管理员身份发布并直接通过审核。"><form onSubmit={submitReply} className="p-5"><blockquote className="mb-4 max-h-32 overflow-y-auto rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-500">{replyTo?.content}</blockquote><Field label="回复内容" required><Textarea autoFocus rows={6} value={reply} onChange={(event) => setReply(event.target.value)} maxLength={2000} placeholder="写下友善、清晰的回复…" /></Field><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setReplyTo(null)}>取消</Button><Button type="submit" loading={replying} disabled={!reply.trim()}><MessageSquareReply className="h-4 w-4" />发布回复</Button></div></form></Modal>
      <ConfirmDialog open={deleteIds.length > 0} onClose={() => setDeleteIds([])} onConfirm={() => void remove()} loading={processing} title="删除评论" description={`确定删除这条评论吗？其关联回复可能也会受到影响，此操作无法撤销。`} confirmText="确认删除" />
      <ConfirmDialog open={!!batchAction} onClose={() => setBatchAction(null)} onConfirm={() => void executeBatch()} loading={processing} danger={batchAction === "delete" || batchAction === "rejected"} title={batchAction === "delete" ? "批量删除评论" : batchAction === "rejected" ? "批量拒绝评论" : "批量通过评论"} description={`将对选中的 ${selected.size} 条评论执行此操作。${batchAction === "delete" ? "删除后无法恢复，" : ""}是否继续？`} confirmText="确认执行" />
    </>
  );
}
