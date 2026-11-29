"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, RefreshCw, XCircle } from "lucide-react";
import { api, normalizeList } from "./api";
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, Textarea, useToast } from "./ui";
import { errorMessage, formatDate } from "./utils";

type PendingPost = { id: string; title: string; excerpt: string; status: string; reviewStatus: string; reviewNote: string; submittedAt?: string; updatedAt: string; author: { id: string; username: string }; category?: { name: string } };

export function ReviewManager() {
  const [items, setItems] = useState<PendingPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [processing, setProcessing] = useState("");
  const { toast } = useToast();
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await api<unknown>("/posts?status=pending&pageSize=100&sort=latest"); setItems(normalizeList<PendingPost>(response.data)); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function review(post: PendingPost, approved: boolean) {
    setProcessing(post.id);
    try {
      await api(`/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: approved ? "published" : "draft",
          reviewStatus: approved ? "approved" : "rejected",
          reviewNote: notes[post.id] || (approved ? "审核通过" : "请根据审核意见修改后重新提交"),
          ...(approved ? { publishedAt: new Date().toISOString() } : {}),
        }),
      });
      toast(approved ? "文章已审核通过并发布" : "文章已驳回，作者可修改后重新提交"); await load();
    } catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setProcessing(""); }
  }
  return <><PageHeader title="多作者审核" description="editor 提交的文章在这里由 admin 审核；每次通过与驳回都会记录操作人、时间和意见。" actions={<Button variant="secondary" onClick={() => void load()}><RefreshCw className="h-4 w-4" />刷新待审</Button>} />
    {loading ? <Card><LoadingState rows={5} /></Card> : error ? <ErrorState message={error} retry={() => void load()} /> : items.length === 0 ? <Card><EmptyState title="没有待审核文章" description="新的提交会出现在这里，已处理文章可在文章管理中查看。" /></Card> : <div className="space-y-4">{items.map((post) => <Card key={post.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge tone="amber">待审核</Badge><span className="text-xs text-slate-400">{post.author.username} · {post.category?.name || "未分类"} · 提交于 {formatDate(post.submittedAt || post.updatedAt)}</span></div><h2 className="mt-3 text-lg font-semibold text-slate-800">{post.title}</h2><p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500">{post.excerpt}</p></div><Link href={`/admin/posts/${post.id}`} className="inline-flex items-center gap-1.5 text-xs text-violet-600"><Eye className="h-4 w-4" />检查全文</Link></div><Textarea className="mt-4" rows={2} value={notes[post.id] ?? post.reviewNote ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="审核意见：驳回时说明需要修改的内容，通过时可留空" maxLength={2000} aria-label={`${post.title} 审核意见`} /><div className="mt-4 flex flex-wrap justify-end gap-2"><Button variant="secondary" loading={processing === post.id} onClick={() => void review(post, false)}><XCircle className="h-4 w-4" />驳回修改</Button><Button loading={processing === post.id} onClick={() => void review(post, true)}><CheckCircle2 className="h-4 w-4" />通过并发布</Button></div></Card>)}</div>}
  </>;
}
