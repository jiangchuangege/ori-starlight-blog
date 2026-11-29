"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, File, Paperclip, Trash2, Upload } from "lucide-react";
import { api, normalizeList, uploadFile } from "./api";
import { Button, ConfirmDialog, useToast } from "./ui";
import { errorMessage } from "./utils";

export type AttachmentItem = { id: string; name: string; url: string; mimeType: string; size: number; downloads: number };
function bytes(size: number) { return size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`; }

export function AttachmentManager({ postId }: { postId?: string }) {
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [target, setTarget] = useState<AttachmentItem | null>(null);
  const [forceTarget, setForceTarget] = useState<AttachmentItem | null>(null);
  const [error, setError] = useState("");
  const { toast } = useToast();
  const load = useCallback(async () => {
    if (!postId) return;
    try { const response = await api<unknown>(`/posts/${postId}/attachments`); setItems(normalizeList<AttachmentItem>(response.data)); }
    catch (reason) { setError(errorMessage(reason)); }
  }, [postId]);
  useEffect(() => { void load(); }, [load]);
  async function upload(file?: File) {
    if (!file || !postId) return;
    setError(""); setProgress(0);
    try { await uploadFile(file, setProgress, `/posts/${postId}/attachments`, { name: file.name }); toast("附件上传成功"); await load(); }
    catch (reason) { setError(errorMessage(reason)); }
    finally { setProgress(null); }
  }
  async function remove(force = false, item = target) {
    if (!item) return;
    try { await api(`/attachments/${item.id}${force ? "?force=true" : ""}`, { method: "DELETE" }); toast("附件已移入媒体回收站"); setTarget(null); setForceTarget(null); setError(""); await load(); }
    catch (reason) { const message = errorMessage(reason); setError(message); if (message.includes("仍引用")) setForceTarget(item); setTarget(null); }
  }
  if (!postId) return <div className="rounded-xl border border-dashed border-slate-200 p-4 text-xs leading-5 text-slate-400">首次保存文章后可上传附件。附件支持 PDF、ZIP、DOCX、TXT、Markdown、CSV、SRT 和 VTT，每篇最多 20 个。</div>;
  return <div className="rounded-xl border border-slate-200 p-4"><div className="flex items-center justify-between gap-3"><div><p className="flex items-center gap-2 text-sm font-medium text-slate-700"><Paperclip className="h-4 w-4" />文章附件</p><p className="mt-1 text-xs text-slate-400">下载继承文章公开、登录和密码权限，并统计次数。</p></div><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"><Upload className="h-4 w-4" />{progress === null ? "上传附件" : `上传 ${progress}%`}<input type="file" className="sr-only" accept=".pdf,.zip,.docx,.txt,.md,.markdown,.csv,.srt,.vtt" disabled={progress !== null} onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label></div>{progress !== null && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-violet-500 transition-all" style={{ width: `${progress}%` }} /></div>}{error && <div className="mt-3 rounded-lg bg-rose-50 p-3 text-xs leading-5 text-rose-600" role="alert">{error}</div>}{items.length > 0 && <ul className="mt-4 space-y-2">{items.map((item) => <li key={item.id} className="flex items-center gap-3 rounded-lg bg-slate-50 p-3"><File className="h-4 w-4 shrink-0 text-violet-500" /><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium text-slate-700">{item.name}</p><p className="mt-0.5 text-[10px] text-slate-400">{item.mimeType} · {bytes(item.size)} · {item.downloads} 次下载</p></div><a href={`/api/v1/attachments/${item.id}/download`} className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-violet-600" aria-label={`下载 ${item.name}`}><Download className="h-4 w-4" /></a><button onClick={() => setTarget(item)} className="rounded-lg p-2 text-slate-400 hover:bg-white hover:text-rose-600" aria-label={`删除 ${item.name}`}><Trash2 className="h-4 w-4" /></button></li>)}</ul>}{target && <ConfirmDialog open onClose={() => setTarget(null)} onConfirm={() => void remove(false)} title="删除文章附件" description={`确定删除“${target.name}”吗？如果正文仍引用，服务端会阻止删除并给出提示。`} confirmText="确认删除" />}{forceTarget && <ConfirmDialog open onClose={() => setForceTarget(null)} onConfirm={() => void remove(true, forceTarget)} title="强制删除被引用附件" description={`“${forceTarget.name}”仍被正文引用，删除后下载链接会失效。确定继续吗？`} confirmText="仍要强制删除" />}</div>;
}
