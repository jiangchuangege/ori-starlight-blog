"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, FileText, RefreshCw, Settings2, ShieldCheck, UploadCloud, X } from "lucide-react";
import { api, normalizeList } from "./api";
import { Badge, Button, Input, Modal, Select, useToast } from "./ui";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 20 * 1024 * 1024;

type Source = "auto" | "wordpress" | "hexo" | "ghost";
type Conflict = "skip" | "rename" | "overwrite";
type Category = { id: string; name: string };
type FieldMapping = {
  title: "source" | "filename";
  slug: "source" | "title" | "filename";
  excerpt: "source" | "generated";
  content: "auto" | "html" | "mobiledoc" | "lexical" | "plaintext";
  status: "source" | "draft" | "published";
  publishedAt: "source" | "now";
  tags: "source" | "ignore";
  categories: "source" | "ignore";
  cover: "source" | "ignore";
};
type ResultRow = {
  key: string;
  file: string;
  sourceId?: string;
  ok: boolean;
  action: "created" | "overwritten" | "skipped" | "failed";
  title?: string;
  slug?: string;
  postId?: string;
  status?: string;
  errors: string[];
  warnings: string[];
};
type Summary = {
  total: number;
  success: number;
  created: number;
  overwritten: number;
  skipped: number;
  failed: number;
  dryRun: boolean;
  atomic: true;
};
type ImportResponse = {
  results: ResultRow[];
  summary: Summary;
  dryRun: boolean;
  atomic: true;
  files: { name: string; format: string; count: number; warnings: string[] }[];
};

const defaultMapping: FieldMapping = {
  title: "source",
  slug: "source",
  excerpt: "source",
  content: "auto",
  status: "draft",
  publishedAt: "source",
  tags: "source",
  categories: "source",
  cover: "source",
};

function formatSize(size: number) {
  return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export function ExternalImportModal({ open, onClose, onImported }: { open: boolean; onClose: () => void; onImported?: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [source, setSource] = useState<Source>("auto");
  const [conflict, setConflict] = useState<Conflict>("skip");
  const [categoryId, setCategoryId] = useState("");
  const [appendTags, setAppendTags] = useState("");
  const [mapping, setMapping] = useState<FieldMapping>(defaultMapping);
  const [preview, setPreview] = useState<ImportResponse | null>(null);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<"preview" | "import" | "retry" | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setFiles([]); setSource("auto"); setConflict("skip"); setCategoryId(""); setAppendTags("");
    setMapping(defaultMapping); setPreview(null); setResult(null); setSelectedKeys(new Set()); setBusy(null);
    api<unknown>("/categories").then((response) => setCategories(normalizeList<Category>(response.data))).catch(() => undefined);
  }, [open]);

  const clearOutput = () => { setPreview(null); setResult(null); setSelectedKeys(new Set()); };

  function updateMapping<K extends keyof FieldMapping>(key: K, value: FieldMapping[K]) {
    setMapping((current) => ({ ...current, [key]: value }));
    clearOutput();
  }

  const addFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    const invalid = incoming.find((file) => !/\.(?:xml|wxr|md|markdown|json)$/i.test(file.name));
    if (invalid) { toast(`${invalid.name} 不是支持的导出文件`, "error"); return; }
    const oversized = incoming.find((file) => file.size > MAX_FILE_SIZE);
    if (oversized) { toast(`${oversized.name} 超过 10MB 单文件上限`, "error"); return; }
    setFiles((current) => {
      const merged = [...current];
      for (const file of incoming) {
        if (!merged.some((entry) => entry.name === file.name && entry.size === file.size && entry.lastModified === file.lastModified)) merged.push(file);
      }
      if (merged.length > MAX_FILES) { toast(`单次最多选择 ${MAX_FILES} 个文件`, "error"); return current; }
      if (merged.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_SIZE) { toast("单次上传总大小不能超过 20MB", "error"); return current; }
      return merged;
    });
    clearOutput();
  };

  const removeFile = (target: File) => {
    setFiles((current) => current.filter((file) => file !== target));
    clearOutput();
  };

  const makeForm = (dryRun: boolean, keys?: string[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    form.append("source", source);
    form.append("dryRun", String(dryRun));
    form.append("conflict", conflict);
    form.append("fieldMapping", JSON.stringify(mapping));
    if (categoryId) form.append("categoryId", categoryId);
    if (appendTags.trim()) form.append("appendTags", appendTags.trim());
    if (keys) form.append("itemKeys", JSON.stringify(keys));
    return form;
  };

  async function run(dryRun: boolean, keys?: string[]) {
    if (!files.length) { toast("请先选择导出文件", "error"); return; }
    setBusy(dryRun ? "preview" : keys ? "retry" : "import");
    try {
      const response = await api<ImportResponse>("/posts/import-external", { method: "POST", body: makeForm(dryRun, keys) });
      const data = response.data;
      if (dryRun) {
        setPreview(data);
        setResult(null);
        setSelectedKeys(new Set(data.results.filter((row) => row.ok && row.action !== "skipped").map((row) => row.key)));
        toast(`预览完成：${data.summary.created} 篇可新增，${data.summary.overwritten} 篇将覆盖，${data.summary.failed} 篇有错误`, data.summary.failed ? "info" : "success");
      } else if (keys) {
        setResult((current) => {
          if (!current) return data;
          const retries = new Map(data.results.map((row) => [row.key, row]));
          const results = current.results.map((row) => retries.get(row.key) || row);
          const summary: Summary = {
            total: results.length,
            success: results.filter((row) => row.ok && row.action !== "skipped").length,
            created: results.filter((row) => row.ok && row.action === "created").length,
            overwritten: results.filter((row) => row.ok && row.action === "overwritten").length,
            skipped: results.filter((row) => row.action === "skipped").length,
            failed: results.filter((row) => !row.ok).length,
            dryRun: false,
            atomic: true,
          };
          return { ...data, results, summary };
        });
        if (data.summary.success) onImported?.();
        toast(`重试完成：成功 ${data.summary.success}，失败 ${data.summary.failed}`, data.summary.failed ? "error" : "success");
      } else {
        setResult(data);
        setPreview(null);
        setSelectedKeys(new Set());
        if (data.summary.success) onImported?.();
        toast(data.summary.failed ? "本批次存在失败项，事务已回滚，没有文章被写入" : `事务提交成功：导入 ${data.summary.success} 篇，跳过 ${data.summary.skipped} 篇`, data.summary.failed ? "error" : "success");
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : "操作失败，请稍后重试", "error");
    } finally {
      setBusy(null);
    }
  }

  const retryKeys = result?.results.filter((row) => !row.ok).map((row) => row.key) || [];
  const selectable = preview?.results.filter((row) => row.ok && row.action !== "skipped") || [];
  const allSelected = selectable.length > 0 && selectable.every((row) => selectedKeys.has(row.key));

  const toggleAll = () => {
    setSelectedKeys(allSelected ? new Set() : new Set(selectable.map((row) => row.key)));
  };
  const toggleOne = (key: string) => {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const renderRows = (response: ImportResponse, isPreview: boolean) => (
    <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
      {response.results.map((row, index) => (
        <div key={row.key} className="rounded-xl border border-slate-100 bg-white px-3 py-2.5 text-xs">
          <div className="flex items-start gap-2">
            {isPreview ? (
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-violet-600 disabled:opacity-30"
                checked={selectedKeys.has(row.key)}
                disabled={!row.ok || row.action === "skipped"}
                onChange={() => toggleOne(row.key)}
                aria-label={`选择 ${row.title || row.file}`}
              />
            ) : row.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="max-w-full truncate font-medium text-slate-800">{row.title || `未命名文章 #${index + 1}`}</span>
                <Badge tone={!row.ok ? "red" : row.action === "skipped" ? "amber" : row.action === "overwritten" ? "violet" : "green"}>
                  {!row.ok ? (isPreview ? "校验失败" : "失败") : row.action === "skipped" ? "跳过" : row.action === "overwritten" ? (isPreview ? "将覆盖" : "已覆盖") : (isPreview ? "将新增" : "已新增")}
                </Badge>
                {row.status && <Badge>{row.status}</Badge>}
              </div>
              <p className="mt-1 truncate text-slate-400">{row.file}{row.slug ? ` · ${row.slug}` : ""}</p>
              {row.errors.length > 0 && <p className="mt-1.5 text-rose-600">{row.errors.join("；")}</p>}
              {row.warnings.length > 0 && <p className="mt-1.5 text-amber-600">{row.warnings.join("；")}</p>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="从其他平台导入文章" description="支持 WordPress WXR、Hexo Markdown 和 Ghost JSON；预览通过后再确认写入。" size="xl">
      <div className="space-y-5 p-5">
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") inputRef.current?.click(); }}
          onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => { event.preventDefault(); setDragOver(false); addFiles(event.dataTransfer.files); }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center outline-none transition focus-visible:ring-4 focus-visible:ring-violet-100 ${dragOver ? "border-violet-400 bg-violet-50" : "border-slate-200 bg-slate-50 hover:border-violet-300 hover:bg-violet-50/40"}`}
        >
          <UploadCloud className="mb-3 h-8 w-8 text-violet-500" />
          <p className="text-sm font-medium text-slate-700">点击选择或拖拽导出文件</p>
          <p className="mt-1 text-xs text-slate-400">.xml / .wxr / .md / .markdown / .json，最多 10 个，单个 10MB、总计 20MB</p>
          <input ref={inputRef} type="file" multiple accept=".xml,.wxr,.md,.markdown,.json,text/xml,application/json,text/markdown" className="hidden" onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
        </div>

        {files.length > 0 && (
          <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-100 p-2">
            {files.map((file) => (
              <div key={`${file.name}-${file.size}-${file.lastModified}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate text-slate-700">{file.name}</span>
                <span className="text-xs text-slate-400">{formatSize(file.size)}</span>
                <button type="button" onClick={(event) => { event.stopPropagation(); removeFile(file); }} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`移除 ${file.name}`}><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5 text-xs font-medium text-slate-600">来源格式
            <Select value={source} onChange={(event) => { setSource(event.target.value as Source); clearOutput(); }} className="h-9 bg-white text-xs">
              <option value="auto">自动识别</option><option value="wordpress">WordPress WXR</option><option value="hexo">Hexo Markdown</option><option value="ghost">Ghost JSON</option>
            </Select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600">发布状态
            <Select value={mapping.status} onChange={(event) => updateMapping("status", event.target.value as FieldMapping["status"])} className="h-9 bg-white text-xs">
              <option value="draft">全部存为草稿</option><option value="source">保留来源状态</option><option value="published">全部发布</option>
            </Select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600">冲突处理
            <Select value={conflict} onChange={(event) => { setConflict(event.target.value as Conflict); clearOutput(); }} className="h-9 bg-white text-xs">
              <option value="skip">跳过冲突</option><option value="rename">重命名 slug</option><option value="overwrite">覆盖已有文章</option>
            </Select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600">目标分类
            <Select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); clearOutput(); }} className="h-9 bg-white text-xs">
              <option value="">按来源分类</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </Select>
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <Input value={appendTags} onChange={(event) => { setAppendTags(event.target.value); clearOutput(); }} placeholder="追加标签（逗号分隔，可选）" className="h-9 bg-white text-xs" />
          </div>
        </div>

        <details className="rounded-2xl border border-slate-100">
          <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium text-slate-700"><Settings2 className="h-4 w-4 text-violet-500" />字段映射选项</summary>
          <div className="grid gap-3 border-t border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs text-slate-500">标题<Select value={mapping.title} onChange={(event) => updateMapping("title", event.target.value as FieldMapping["title"])} className="h-9 text-xs"><option value="source">来源标题</option><option value="filename">文件名</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">Slug<Select value={mapping.slug} onChange={(event) => updateMapping("slug", event.target.value as FieldMapping["slug"])} className="h-9 text-xs"><option value="source">来源 slug（缺失用标题）</option><option value="title">根据标题生成</option><option value="filename">根据文件名生成</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">正文<Select value={mapping.content} onChange={(event) => updateMapping("content", event.target.value as FieldMapping["content"])} className="h-9 text-xs"><option value="auto">自动选择</option><option value="html">HTML 字段（转 Markdown）</option><option value="mobiledoc">Ghost Mobiledoc</option><option value="lexical">Ghost Lexical</option><option value="plaintext">纯文本字段</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">摘要<Select value={mapping.excerpt} onChange={(event) => updateMapping("excerpt", event.target.value as FieldMapping["excerpt"])} className="h-9 text-xs"><option value="source">来源摘要</option><option value="generated">自动生成</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">发布日期<Select value={mapping.publishedAt} onChange={(event) => updateMapping("publishedAt", event.target.value as FieldMapping["publishedAt"])} className="h-9 text-xs"><option value="source">保留来源日期</option><option value="now">使用导入时间</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">标签<Select value={mapping.tags} onChange={(event) => updateMapping("tags", event.target.value as FieldMapping["tags"])} className="h-9 text-xs"><option value="source">导入来源标签</option><option value="ignore">忽略来源标签</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">分类<Select value={mapping.categories} onChange={(event) => updateMapping("categories", event.target.value as FieldMapping["categories"])} className="h-9 text-xs"><option value="source">导入来源分类</option><option value="ignore">忽略来源分类</option></Select></label>
            <label className="space-y-1 text-xs text-slate-500">封面<Select value={mapping.cover} onChange={(event) => updateMapping("cover", event.target.value as FieldMapping["cover"])} className="h-9 text-xs"><option value="source">使用来源封面</option><option value="ignore">不导入封面</option></Select></label>
          </div>
        </details>

        {conflict === "overwrite" && <div className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />覆盖会更新同 slug 或同标题文章的正文、分类和标签；现有更新流程会保留版本记录。</div>}

        {preview && (
          <section className="space-y-3 rounded-2xl border border-violet-100 bg-violet-50/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Eye className="h-4 w-4 text-violet-500" />导入预览</h3><p className="mt-1 text-xs text-slate-500">dryRun 不会创建文章、分类或标签；请选择本次要导入的条目。</p></div>
              <Button size="sm" variant="ghost" onClick={() => { setPreview(null); setSelectedKeys(new Set()); }}><ArrowLeft className="h-3.5 w-3.5" />返回设置</Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="violet">共 {preview.summary.total}</Badge><Badge tone="green">新增 {preview.summary.created}</Badge><Badge tone="violet">覆盖 {preview.summary.overwritten}</Badge><Badge tone="amber">跳过 {preview.summary.skipped}</Badge>{preview.summary.failed > 0 && <Badge tone="red">错误 {preview.summary.failed}</Badge>}
            </div>
            {preview.files.flatMap((file) => file.warnings).length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{preview.files.flatMap((file) => file.warnings).join("；")}</p>}
            <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={allSelected} disabled={!selectable.length} onChange={toggleAll} className="h-4 w-4 accent-violet-600" />全选可导入条目（已选 {selectedKeys.size}）</label>
            {renderRows(preview, true)}
          </section>
        )}

        {result && (
          <section className="space-y-3 rounded-2xl border border-slate-100 bg-slate-50/50 p-4">
            <div><h3 className="text-sm font-semibold text-slate-800">导入结果</h3><p className="mt-1 text-xs text-slate-500">每次确认的选区使用全批次事务；任一条目失败则本次全部回滚。修正文件后可仅重试失败项。</p></div>
            <div className="flex flex-wrap gap-2 text-xs"><Badge tone="violet">共 {result.summary.total}</Badge><Badge tone="green">成功 {result.summary.success}</Badge><Badge tone="amber">跳过 {result.summary.skipped}</Badge>{result.summary.failed > 0 && <Badge tone="red">失败 {result.summary.failed}</Badge>}</div>
            {renderRows(result, false)}
          </section>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <span className="flex items-center gap-1.5 text-xs text-slate-400"><ShieldCheck className="h-3.5 w-3.5" />仅 editor / admin 可用，操作会写入审计日志</span>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={Boolean(busy)}>关闭</Button>
            {result && retryKeys.length > 0 && <Button variant="secondary" loading={busy === "retry"} disabled={Boolean(busy)} onClick={() => void run(false, retryKeys)}><RefreshCw className="h-4 w-4" />重试失败项（{retryKeys.length}）</Button>}
            <Button variant="secondary" loading={busy === "preview"} disabled={Boolean(busy) || !files.length} onClick={() => void run(true)}><Eye className="h-4 w-4" />{preview ? "重新预览" : "预览导入"}</Button>
            <Button variant={conflict === "overwrite" ? "danger" : "primary"} loading={busy === "import"} disabled={Boolean(busy) || !preview || selectedKeys.size === 0} onClick={() => void run(false, [...selectedKeys])}>
              <UploadCloud className="h-4 w-4" />确认导入（{selectedKeys.size}）
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
