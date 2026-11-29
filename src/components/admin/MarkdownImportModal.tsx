"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, Eye, FileText, LoaderCircle, RefreshCw, UploadCloud, X } from "lucide-react";
import { api, normalizeList } from "./api";
import { Badge, Button, Modal, Select, useToast } from "./ui";

interface ImportResultRow {
  file: string; ok: boolean; action: string; title?: string; slug?: string; postId?: string;
  status?: string; excerpt?: string; cover?: string | null; tags?: string[]; categories?: string[]; contentPreview?: string;
  conflict?: { id: string; title: string; slug: string; kind: "slug" | "title" | "both" } | null;
  errors: string[]; warnings: string[];
}
interface Category { id: string; name: string }
type Summary = { total: number; success: number; skipped: number; failed: number };
type ImportResponse = { results: ImportResultRow[]; summary: Summary; dryRun: boolean; atomic: true };

function uploadBatch(files: File[], fields: Record<string, string>, onProgress: (value: number) => void): Promise<ImportResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/v1/posts/import");
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.addEventListener("progress", (event) => { if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100)); });
    xhr.addEventListener("error", () => reject(new Error("网络连接中断，文件尚未确认导入，请重试")));
    xhr.addEventListener("abort", () => reject(new Error("上传已取消")));
    xhr.addEventListener("load", () => {
      let body: { code?: number; message?: string; data?: ImportResponse } | null = null;
      try { body = JSON.parse(xhr.responseText); } catch { reject(new Error("服务器返回了无法识别的响应")); return; }
      if (xhr.status === 401) window.dispatchEvent(new CustomEvent("admin:unauthorized"));
      if (xhr.status < 200 || xhr.status >= 300 || !body?.data) { reject(new Error(body?.message || `导入失败（${xhr.status}）`)); return; }
      onProgress(100); resolve(body.data);
    });
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    xhr.send(form);
  });
}

export function MarkdownImportModal({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported?: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [role, setRole] = useState("editor");
  const [mode, setMode] = useState<"draft" | "published" | "scheduled">("draft");
  const [scheduledAt, setScheduledAt] = useState("");
  const [conflict, setConflict] = useState<"skip" | "rename" | "overwrite">("skip");
  const [categoryId, setCategoryId] = useState("");
  const [appendTags, setAppendTags] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [results, setResults] = useState<ImportResultRow[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [previewKey, setPreviewKey] = useState("");
  const [previewed, setPreviewed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setFiles([]); setResults(null); setSummary(null); setImporting(false); setPreviewKey(""); setPreviewed(false); setProgress(null);
    api<unknown>("/categories").then((res) => setCategories(normalizeList<Category>(res.data))).catch(() => undefined);
    api<{ role: string }>("/auth/me").then((res) => { setRole(res.data.role); if (res.data.role !== "admin") setMode("draft"); }).catch(() => undefined);
  }, [open]);

  const configurationKey = JSON.stringify({
    files: files.map((file) => [file.name, file.size, file.lastModified]), mode, scheduledAt, conflict, categoryId, appendTags,
  });
  const validPreview = previewed && previewKey === configurationKey && summary?.failed === 0;

  const addFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    const rejected = incoming.filter((file) => !/\.(md|markdown)$/i.test(file.name));
    const accepted = incoming.filter((file) => /\.(md|markdown)$/i.test(file.name) && file.size > 0 && file.size <= 2 * 1024 * 1024);
    if (rejected.length) toast(`${rejected.map((file) => file.name).join("、")} 不是 .md / .markdown 文件`, "error");
    if (incoming.some((file) => file.size > 2 * 1024 * 1024)) toast("超过 2MB 的文件未加入队列", "error");
    if (!accepted.length) return;
    setFiles((current) => {
      const merged = [...current];
      for (const file of accepted) if (!merged.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) merged.push(file);
      if (merged.length > 20) toast("单次最多导入 20 个文件，请分批操作", "error");
      return merged.slice(0, 20);
    });
    setResults(null); setSummary(null); setPreviewKey(""); setPreviewed(false);
  };
  const removeFile = (target: File) => { setFiles((current) => current.filter((file) => file !== target)); setResults(null); setSummary(null); setPreviewKey(""); setPreviewed(false); };

  async function runImport(targetFiles: File[], dryRun: boolean) {
    if (!targetFiles.length) { toast("没有可导入的文件", "error"); return; }
    if (mode === "scheduled" && !scheduledAt) { toast("请选择定时发布时间", "error"); return; }
    setImporting(true); setProgress(0);
    if (!dryRun) { setResults(null); setSummary(null); }
    try {
      const fields: Record<string, string> = {
        dryRun: String(dryRun), publish: String(mode === "published"), conflict,
        scheduledAt: mode === "scheduled" ? new Date(scheduledAt).toISOString() : "",
      };
      if (categoryId) fields.categoryId = categoryId;
      if (appendTags.trim()) fields.appendTagIds = appendTags;
      const response = await uploadBatch(targetFiles, fields, setProgress);
      setResults(response.results); setSummary(response.summary); setPreviewed(dryRun);
      setPreviewKey(dryRun ? configurationKey : "");
      if (dryRun) {
        if (response.summary.failed) toast(`预览发现 ${response.summary.failed} 个失败文件，修正后重新预览`, "error");
        else toast("解析与冲突检查完成，确认预览无误后再执行导入", "success");
      } else {
        if (response.summary.failed === 0) {
          toast(`事务提交成功：导入 ${response.summary.success} 篇，跳过 ${response.summary.skipped} 篇`, "success");
          if (response.summary.success > 0) onImported?.();
        } else toast("批次存在失败项，事务已回滚，没有任何文章被写入", "error");
      }
    } catch (error) { toast(error instanceof Error ? error.message : "导入失败，请稍后重试", "error"); }
    finally { setImporting(false); window.setTimeout(() => setProgress(null), 500); }
  }

  const failedFiles = results && !previewed ? files.filter((file) => results.find((result) => result.file === file.name && !result.ok)) : [];
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return <Modal open={open} onClose={() => { if (!importing) onClose(); }} title="导入 Markdown 文章" description="先解析预览，再按批次事务导入；任一文件失败则全部回滚。" size="xl">
    <div className="space-y-4 p-5">
      <div onDragOver={(event) => { event.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(event) => { event.preventDefault(); setDragOver(false); addFiles(event.dataTransfer.files); }} onClick={() => inputRef.current?.click()} className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-9 text-center transition ${dragOver ? "border-violet-400 bg-violet-50" : "border-slate-200 bg-slate-50 hover:border-violet-300 hover:bg-violet-50/40"}`} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") inputRef.current?.click(); }}>
        <UploadCloud className="mb-3 h-8 w-8 text-violet-500" /><p className="text-sm font-medium text-slate-700">点击选择或拖拽 .md 文件到此处</p><p className="mt-1 text-xs text-slate-400">UTF-8 编码；单次最多 20 个、总计 20MB，单个不超过 2MB</p><input ref={inputRef} type="file" accept=".md,.markdown,text/markdown" multiple className="hidden" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <a href="/api/v1/posts/import/template" download className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 hover:underline"><Download className="h-3.5 w-3.5" />下载 frontmatter 模板</a>
        <div className="grid gap-3 text-xs text-slate-500 sm:grid-cols-3">
          <label className="flex items-center gap-1.5">状态：<Select value={mode} onChange={(event) => setMode(event.target.value as typeof mode)} className="h-8 w-32 text-xs"><option value="draft">导入为草稿</option>{role === "admin" && <><option value="published">直接发布</option><option value="scheduled">定时发布</option></>}</Select></label>
          <label className="flex items-center gap-1.5">冲突：<Select value={conflict} onChange={(event) => setConflict(event.target.value as typeof conflict)} className="h-8 w-32 text-xs"><option value="skip">跳过</option><option value="rename">重命名 slug</option><option value="overwrite">覆盖并留版本</option></Select></label>
          <label className="flex items-center gap-1.5">分类：<Select value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className="h-8 w-32 text-xs"><option value="">按 frontmatter</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></label>
        </div>
      </div>
      {role !== "admin" && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">editor 可导入和预览草稿；直接发布、定时发布和覆盖他人文章由服务端禁止。</p>}
      {mode === "scheduled" && <label className="block rounded-xl bg-slate-50 p-3 text-xs text-slate-600"><span className="mb-2 block font-medium">定时发布时间（浏览器时区：{timezone}）</span><input type="datetime-local" value={scheduledAt} min={new Date(Date.now() + 60_000).toISOString().slice(0, 16)} onChange={(event) => setScheduledAt(event.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" /></label>}
      <input value={appendTags} onChange={(event) => setAppendTags(event.target.value)} placeholder="追加标签（逗号分隔，最多 30 个，可选）" className="h-9 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />

      {files.length > 0 && <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-100 p-2">{files.map((file) => <div key={`${file.name}-${file.lastModified}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"><FileText className="h-4 w-4 shrink-0 text-slate-400" /><span className="flex-1 truncate text-slate-700">{file.name}</span><span className="text-xs text-slate-400">{(file.size / 1024).toFixed(1)} KB</span><button onClick={() => removeFile(file)} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`移除 ${file.name}`}><X className="h-3.5 w-3.5" /></button></div>)}</div>}
      {progress !== null && <div role="status"><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500 transition-[width]" style={{ width: `${progress}%` }} /></div><p className="mt-1 text-xs text-slate-500">{progress < 100 ? `上传中 ${progress}%` : "上传完成，服务器正在校验与处理…"}</p></div>}

      {results && summary && <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs"><Badge tone="violet">{previewed ? "预览" : "导入结果"} · 共 {summary.total}</Badge><Badge tone="green">{previewed ? "可执行" : "成功"} {summary.success}</Badge>{summary.skipped > 0 && <Badge tone="amber">跳过 {summary.skipped}</Badge>}{summary.failed > 0 && <Badge tone="red">失败 {summary.failed}</Badge>}</div>
        {!previewed && summary.failed > 0 && <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">本批次采用全量事务：失败时所有新建、覆盖、自动创建的标签与分类均会回滚。</p>}
        <div className="max-h-80 space-y-2 overflow-y-auto">{results.map((result) => <article key={result.file} className="rounded-lg bg-white px-3 py-3 text-xs ring-1 ring-slate-100"><div className="flex items-center gap-2">{result.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> : <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />}<span className="flex-1 truncate font-medium text-slate-700">{result.file}</span><Badge tone={result.action === "failed" ? "red" : result.action === "skipped" ? "amber" : "green"}>{result.action}</Badge></div>{result.title && <div className="mt-2 grid gap-1 pl-6 text-slate-500 sm:grid-cols-2"><p>标题：{result.title}</p><p>Slug：{result.slug || "导入时生成"}</p><p>状态：{result.status}</p>{result.tags?.length ? <p>标签：{result.tags.join("、")}</p> : null}</div>}{result.excerpt && <p className="mt-2 line-clamp-2 pl-6 leading-5 text-slate-500">{result.excerpt}</p>}{previewed && result.contentPreview && <pre className="ml-6 mt-2 max-h-24 overflow-hidden whitespace-pre-wrap rounded-lg bg-slate-50 p-2 font-mono text-[10px] leading-4 text-slate-500">{result.contentPreview}</pre>}{result.conflict && <p className="ml-6 mt-2 rounded bg-amber-50 p-2 text-amber-800">冲突：{result.conflict.kind} → {result.conflict.title}（{result.conflict.slug}）</p>}{result.errors.length > 0 && <p className="mt-2 pl-6 text-rose-600">{result.errors.join("；")}</p>}{result.warnings.length > 0 && <p className="mt-1 pl-6 leading-5 text-amber-600">{result.warnings.join("；")}</p>}</article>)}</div>
      </div>}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4"><Button variant="secondary" disabled={importing} onClick={onClose}>关闭</Button>{results && failedFiles.length > 0 && <Button variant="secondary" onClick={() => void runImport(failedFiles, false)} disabled={importing}><RefreshCw className="h-4 w-4" />重试失败项（{failedFiles.length}）</Button>}{validPreview && <Button variant={conflict === "overwrite" ? "danger" : "primary"} loading={importing} onClick={() => void runImport(files, false)}><UploadCloud className="h-4 w-4" />{conflict === "overwrite" ? "确认覆盖并导入" : "确认执行导入"}</Button>}<Button variant={validPreview ? "secondary" : "primary"} loading={importing} disabled={!files.length} onClick={() => void runImport(files, true)}>{importing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}{previewed ? "重新解析预览" : `解析并预览（${files.length}）`}</Button></div>
    </div>
  </Modal>;
}
