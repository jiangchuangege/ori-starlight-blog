"use client";

import { Check, Copy, File as FileIcon, FileAudio, FileVideo, Folder, Link2, Pencil, RotateCcw, Trash2, UploadCloud, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, normalizeList, Pagination, queryString, uploadFile } from "./api";
import { UploadedMedia } from "./UploadField";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, useToast } from "./ui";
import { absoluteUrl, copyText, cx, errorMessage, formatBytes, formatDate } from "./utils";

interface MediaRow extends UploadedMedia {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  thumbnail?: string;
  type: string;
  groupName: string;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  variants?: string;
  createdAt: string;
  deletedAt?: string | null;
}
interface MediaListData { items: MediaRow[]; groups?: string[] }
interface MediaReference { type: string; id: string; title: string; field: string }
interface ReferenceData { media: { id: string; url: string; originalName: string }; references: MediaReference[]; count: number }
interface UploadTask { id: number; file: File; name: string; size: number; groupName: string; progress: number; status: "uploading" | "done" | "error"; error?: string }
interface BatchResult { media: MediaRow; ok: boolean; error?: string; status?: number }
interface BatchForce { targets: MediaRow[]; count: number; merge: boolean }

type MediaKind = "image" | "video" | "audio" | "attachment";
const MAX_FILES = 20;
const maxSizes: Record<MediaKind, number> = { image: 10 * 1024 * 1024, video: 200 * 1024 * 1024, audio: 50 * 1024 * 1024, attachment: 20 * 1024 * 1024 };
const uploadTypes: Record<string, string[]> = {
  "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/gif": ["gif"], "image/webp": ["webp"], "image/avif": ["avif"],
  "audio/mpeg": ["mp3"], "audio/mp3": ["mp3"], "audio/ogg": ["ogg"], "audio/wav": ["wav"], "audio/x-wav": ["wav"], "audio/mp4": ["m4a", "mp4"], "audio/webm": ["webm"],
  "video/mp4": ["mp4"], "video/webm": ["webm"], "video/ogg": ["ogv"],
  "application/pdf": ["pdf"], "application/zip": ["zip"], "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "text/plain": ["txt", "md", "markdown", "csv", "srt", "vtt"], "text/markdown": ["md", "markdown"], "text/csv": ["csv"],
};
const accept = Array.from(new Set(Object.values(uploadTypes).flat())).map((extension) => `.${extension}`).join(",");

function fileKind(file: File): MediaKind {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  if (file.type.startsWith("audio/")) return "audio";
  return "attachment";
}

function validateFile(file: File): string | null {
  const mimeType = file.type.toLowerCase();
  if (mimeType === "image/svg+xml" || /\.svg$/i.test(file.name)) return "为安全起见不允许上传 SVG";
  if (!file.size) return "不能上传空文件";
  const extensions = uploadTypes[mimeType];
  if (!extensions) return "不支持此文件类型；请选择图片、音视频或常用文档附件";
  const extension = file.name.toLowerCase().split(".").pop() || "";
  if (!file.name.includes(".") || !extensions.includes(extension)) return "文件扩展名与 MIME 类型不匹配";
  const kind = fileKind(file);
  if (file.size > maxSizes[kind]) return `超过 ${formatBytes(maxSizes[kind])} 大小限制`;
  return null;
}

export function MediaManager() {
  const params = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const taskId = useRef(0);
  const referenceRequest = useRef(0);
  const deleteCheckRequest = useRef(0);
  const batchCheckRequest = useRef(0);
  const [items, setItems] = useState<MediaRow[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 18, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(params.get("search") || "");
  const [search, setSearch] = useState(params.get("search") || "");
  const [type, setType] = useState("");
  const [groupFilter, setGroupFilter] = useState(params.get("groupName") || "");
  const [sort, setSort] = useState("latest");
  const [trash, setTrash] = useState(false);
  const [uploadGroup, setUploadGroup] = useState(params.get("groupName") || "default");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [preview, setPreview] = useState<MediaRow | null>(null);
  const [renaming, setRenaming] = useState<MediaRow | null>(null);
  const [name, setName] = useState("");
  const [renamingGroup, setRenamingGroup] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupRenameError, setGroupRenameError] = useState("");
  const [saving, setSaving] = useState(false);
  const [restoringId, setRestoringId] = useState("");
  const [referenceTarget, setReferenceTarget] = useState<MediaRow | null>(null);
  const [referenceResult, setReferenceResult] = useState<ReferenceData | null>(null);
  const [referenceLoading, setReferenceLoading] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [deleting, setDeleting] = useState<MediaRow | null>(null);
  const [deletingReferences, setDeletingReferences] = useState<ReferenceData | null>(null);
  const [deleteChecking, setDeleteChecking] = useState(false);
  const [deleteCheckError, setDeleteCheckError] = useState("");
  const [forceDeleting, setForceDeleting] = useState<{ media: MediaRow; count: number } | null>(null);
  const [batchTargets, setBatchTargets] = useState<MediaRow[] | null>(null);
  const [batchReferences, setBatchReferences] = useState<Record<string, number>>({});
  const [batchReferenceErrors, setBatchReferenceErrors] = useState(0);
  const [batchChecking, setBatchChecking] = useState(false);
  const [batchForce, setBatchForce] = useState<BatchForce | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(null);
  const [batchProcessing, setBatchProcessing] = useState(false);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api<MediaListData>(`/media${queryString({ page, pageSize: 18, search, type, groupName: groupFilter, sort, trash })}`);
      const list = normalizeList<MediaRow>(response.data);
      setItems(list);
      setGroups(response.data.groups || Array.from(new Set(list.map((item) => item.groupName).filter(Boolean))));
      setSelected(new Set());
      if (response.pagination) {
        setPagination(response.pagination);
        if (page > response.pagination.totalPages) setPage(response.pagination.totalPages);
      } else setPagination({ page, pageSize: 18, total: list.length, totalPages: 1 });
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [page, search, type, groupFilter, sort, trash]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (params.get("upload") === "1") window.setTimeout(() => inputRef.current?.click(), 300); }, [params]);

  const selectedItems = useMemo(() => items.filter((item) => selected.has(item.id)), [items, selected]);
  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));
  const batchReferenceCount = Object.values(batchReferences).reduce((total, count) => total + count, 0);
  const batchReferencedFiles = Object.values(batchReferences).filter((count) => count > 0).length;
  const batchSuccessCount = batchResults?.filter((result) => result.ok).length || 0;
  const batchFailedResults = batchResults?.filter((result) => !result.ok) || [];

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function switchTrash() {
    setTrash((current) => !current);
    setPage(1);
    setGroupFilter("");
    setSelected(new Set());
    setPreview(null);
    setUploadGroup("default");
  }

  async function runUploads(uploadTasks: UploadTask[]) {
    if (!uploadTasks.length) return;
    const ids = new Set(uploadTasks.map((task) => task.id));
    setTasks((current) => current.map((task) => ids.has(task.id) ? { ...task, progress: 0, status: "uploading", error: undefined } : task));
    let failed = 0;
    await Promise.all(uploadTasks.map(async (task) => {
      const update = (values: Partial<UploadTask>) => setTasks((current) => current.map((item) => item.id === task.id ? { ...item, ...values } : item));
      try {
        await uploadFile<UploadedMedia>(task.file, (progress) => update({ progress }), "/media", { type: fileKind(task.file), groupName: task.groupName });
        update({ progress: 100, status: "done" });
      } catch (reason) {
        failed += 1;
        update({ status: "error", error: errorMessage(reason) });
      }
    }));
    await load();
    toast(`上传任务已完成：成功 ${uploadTasks.length - failed} 个，失败 ${failed} 个`, failed ? "info" : "success");
  }

  async function upload(files: File[]) {
    if (!files.length || trash) return;
    if (files.length > MAX_FILES) {
      toast(`每次最多上传 ${MAX_FILES} 个文件，请重新选择`, "error");
      return;
    }
    const valid: File[] = [];
    for (const file of files) {
      const validationError = validateFile(file);
      if (validationError) toast(`${file.name}：${validationError}`, "error");
      else valid.push(file);
    }
    const targetGroup = uploadGroup.trim().slice(0, 80) || "default";
    const newTasks = valid.map((file): UploadTask => ({ id: ++taskId.current, file, name: file.name, size: file.size, groupName: targetGroup, progress: 0, status: "uploading" }));
    setTasks((current) => [...newTasks, ...current].slice(0, 40));
    await runUploads(newTasks);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void upload(Array.from(event.dataTransfer.files));
  }

  async function copy(media: MediaRow) {
    try {
      await copyText(absoluteUrl(media.url));
      toast("文件链接已复制");
    } catch {
      toast("复制失败，请手动复制", "error");
    }
  }

  async function copySelected() {
    if (!selectedItems.length) return;
    try {
      await copyText(selectedItems.map((media) => absoluteUrl(media.url)).join("\n"));
      toast(`已复制 ${selectedItems.length} 个文件链接`);
    } catch {
      toast("批量复制失败，请手动复制", "error");
    }
  }

  async function rename() {
    if (!renaming || !name.trim()) return;
    setSaving(true);
    try {
      await api(`/media/${renaming.id}`, { method: "PATCH", body: JSON.stringify({ originalName: name.trim() }) });
      toast("文件已重命名");
      setRenaming(null);
      await load();
    } catch (reason) {
      toast(errorMessage(reason), "error");
    } finally {
      setSaving(false);
    }
  }

  async function renameGroup() {
    const targetName = groupName.trim();
    if (!renamingGroup || !targetName || renamingGroup === targetName) return;
    setSaving(true);
    setGroupRenameError("");
    try {
      const groupItems: MediaRow[] = [];
      let groupPage = 1;
      let totalPages = 1;
      do {
        const response = await api<MediaListData>(`/media${queryString({ page: groupPage, pageSize: 100, groupName: renamingGroup, sort: "latest" })}`);
        groupItems.push(...normalizeList<MediaRow>(response.data));
        totalPages = response.pagination?.totalPages || 1;
        groupPage += 1;
      } while (groupPage <= totalPages);
      const results = await Promise.all(groupItems.map(async (media): Promise<string | null> => {
        try {
          await api(`/media/${media.id}`, { method: "PATCH", body: JSON.stringify({ groupName: targetName }) });
          return null;
        } catch (reason) {
          return `${media.originalName}：${errorMessage(reason)}`;
        }
      }));
      const failures = results.filter((result): result is string => Boolean(result));
      if (failures.length) {
        const message = `分组重命名部分完成：成功 ${groupItems.length - failures.length} 项，失败 ${failures.length} 项。${failures[0]}`;
        setGroupRenameError(message);
        toast(message, "info");
        await load();
      } else {
        toast(`分组已重命名为“${targetName}”${groupItems.length ? `，共更新 ${groupItems.length} 项` : ""}`);
        setRenamingGroup(null);
        setGroupFilter(targetName);
        setUploadGroup(targetName);
        setPage(1);
      }
    } catch (reason) {
      setGroupRenameError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }

  async function getReferences(media: MediaRow) {
    const response = await api<ReferenceData>(`/media/${media.id}/references`);
    return response.data;
  }

  async function openReferences(media: MediaRow) {
    const requestId = ++referenceRequest.current;
    setReferenceTarget(media);
    setReferenceResult(null);
    setReferenceError("");
    setReferenceLoading(true);
    try {
      const result = await getReferences(media);
      if (requestId === referenceRequest.current) setReferenceResult(result);
    } catch (reason) {
      if (requestId === referenceRequest.current) setReferenceError(errorMessage(reason));
    } finally {
      if (requestId === referenceRequest.current) setReferenceLoading(false);
    }
  }

  async function beginDelete(media: MediaRow) {
    const requestId = ++deleteCheckRequest.current;
    setDeleting(media);
    setDeletingReferences(null);
    setDeleteCheckError("");
    setDeleteChecking(true);
    try {
      const result = await getReferences(media);
      if (requestId === deleteCheckRequest.current) setDeletingReferences(result);
    } catch (reason) {
      if (requestId === deleteCheckRequest.current) setDeleteCheckError(errorMessage(reason));
    } finally {
      if (requestId === deleteCheckRequest.current) setDeleteChecking(false);
    }
  }

  async function deleteMedia(media: MediaRow, force = false) {
    setSaving(true);
    try {
      await api(`/media/${media.id}${force ? "?force=true" : ""}`, { method: "DELETE" });
      toast(force ? "文件已强制移入回收站（软删除，可恢复）" : "文件已移入回收站（软删除，可恢复）");
      setDeleting(null);
      setForceDeleting(null);
      await load();
    } catch (reason) {
      if (!force && reason instanceof ApiError && reason.status === 409) {
        let count = 0;
        try { count = (await getReferences(media)).count; } catch { count = deletingReferences?.count || 0; }
        setDeleting(null);
        setForceDeleting({ media, count });
      } else toast(errorMessage(reason), "error");
    } finally {
      setSaving(false);
    }
  }

  function remove() {
    if (!deleting || deleteChecking) return;
    if (deletingReferences?.count) {
      setForceDeleting({ media: deleting, count: deletingReferences.count });
      setDeleting(null);
      return;
    }
    void deleteMedia(deleting);
  }

  async function restore(media: MediaRow) {
    setRestoringId(media.id);
    try {
      await api(`/media/${media.id}/restore`, { method: "POST" });
      toast("文件已恢复到媒体库");
      await load();
    } catch (reason) {
      toast(errorMessage(reason), "error");
    } finally {
      setRestoringId("");
    }
  }

  async function openBatchDelete() {
    const targets = selectedItems;
    if (!targets.length || trash) return;
    const requestId = ++batchCheckRequest.current;
    setBatchResults(null);
    setBatchTargets(targets);
    setBatchReferences({});
    setBatchReferenceErrors(0);
    setBatchChecking(true);
    const counts: Record<string, number> = {};
    let errors = 0;
    await Promise.all(targets.map(async (media) => {
      try { counts[media.id] = (await getReferences(media)).count; }
      catch { errors += 1; }
    }));
    if (requestId !== batchCheckRequest.current) return;
    setBatchReferences(counts);
    setBatchReferenceErrors(errors);
    setBatchChecking(false);
  }

  function closeBatchDelete() {
    batchCheckRequest.current += 1;
    setBatchTargets(null);
    setBatchChecking(false);
  }

  function confirmBatchDelete() {
    if (!batchTargets || batchChecking) return;
    if (batchReferenceCount > 0) {
      setBatchForce({ targets: batchTargets, count: batchReferenceCount, merge: false });
      setBatchTargets(null);
      return;
    }
    void executeBatchDelete(batchTargets);
  }

  async function executeBatchDelete(targets: MediaRow[], force = false, merge = false) {
    if (!targets.length) return;
    setBatchProcessing(true);
    const previous = merge ? batchResults || [] : [];
    try {
      const results = await Promise.all(targets.map(async (media): Promise<BatchResult> => {
        try {
          await api(`/media/${media.id}${force ? "?force=true" : ""}`, { method: "DELETE" });
          return { media, ok: true };
        } catch (reason) {
          return { media, ok: false, error: errorMessage(reason), status: reason instanceof ApiError ? reason.status : 0 };
        }
      }));
      const resultMap = new Map(results.map((result) => [result.media.id, result]));
      const finalResults = merge ? previous.map((result) => resultMap.get(result.media.id) || result) : results;
      const succeeded = results.filter((result) => result.ok).length;
      const failed = results.length - succeeded;
      setBatchTargets(null);
      setBatchForce(null);
      setBatchResults(finalResults);
      toast(`批量删除完成：成功 ${succeeded} 项，失败 ${failed} 项${failed ? "，可在结果中逐项重试" : ""}`, failed ? "info" : "success");
      if (succeeded) await load();
    } finally {
      setBatchProcessing(false);
    }
  }

  function retryBatchRows(rows: BatchResult[]) {
    if (!rows.length || batchProcessing) return;
    const targets = rows.map((result) => result.media);
    if (rows.some((result) => result.status === 409)) setBatchForce({ targets, count: 0, merge: true });
    else void executeBatchDelete(targets, false, true);
  }

  const hasFilters = Boolean(search || type || groupFilter);

  return (
    <>
      <PageHeader
        title="媒体库"
        description={trash ? "查看并恢复已软删除的媒体，物理文件仍保留。" : "集中管理文章插图、音视频、附件与站点素材。"}
        actions={<><Button variant="secondary" onClick={switchTrash}>{trash ? <RotateCcw className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}{trash ? "返回媒体库" : "回收站"}</Button>{!trash && <Button onClick={() => inputRef.current?.click()}><UploadCloud className="h-4 w-4" />上传文件</Button>}</>}
      />
      <input ref={inputRef} type="file" multiple accept={accept} disabled={trash} className="sr-only" onChange={(event) => { void upload(Array.from(event.target.files || [])); event.target.value = ""; }} aria-label="选择多个媒体文件" />

      {!trash ? <>
        <Card className={cx("mb-6 border-2 border-dashed p-6 text-center transition", dragging ? "border-violet-400 bg-violet-50" : "border-slate-200 bg-white/60")}>
          <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop} className="flex flex-col items-center">
            <span className="rounded-2xl bg-violet-50 p-3 text-violet-500"><UploadCloud className="h-7 w-7" /></span>
            <p className="mt-3 text-sm font-medium text-slate-700">拖拽多个文件到这里上传</p>
            <p className="mt-1 text-xs text-slate-400">图片 10MB · 音频 50MB · 视频 200MB · 附件 20MB；单次最多 20 个，禁止 SVG</p>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">支持 JPG、PNG、WebP、GIF、AVIF、MP4、WebM、OGV、MP3、OGG、WAV、M4A、PDF、ZIP、DOCX、TXT、Markdown、CSV、SRT、VTT</p>
            <div className="mt-3 flex w-full max-w-xs items-center gap-2 text-left"><Folder className="h-4 w-4 shrink-0 text-slate-400" /><Input value={uploadGroup} onChange={(event) => setUploadGroup(event.target.value)} onBlur={() => setUploadGroup((current) => current.trim() || "default")} maxLength={80} aria-label="上传文件所属分组" placeholder="上传分组，默认 default" className="h-8 text-xs" /></div>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => inputRef.current?.click()}>或点击选择文件</Button>
          </div>
        </Card>
        {tasks.length > 0 && <Card className="mb-6 p-4">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-700">上传任务</h2><button className="text-xs text-slate-400 hover:text-slate-600" onClick={() => setTasks((current) => current.filter((task) => task.status !== "done"))}>清除已完成</button></div>
          <div className="grid gap-3 lg:grid-cols-2">{tasks.map((task) => <div key={task.id} className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-xs"><span className="min-w-0 flex-1 truncate font-medium text-slate-600">{task.name}</span><span className="text-slate-400">{formatBytes(task.size)}</span>{task.status === "uploading" && <span className="text-violet-600">{task.progress}%</span>}{task.status === "done" && <Check className="h-4 w-4 text-emerald-500" />}{task.status === "error" && <X className="h-4 w-4 text-rose-500" />}</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${task.name} 上传进度`} aria-valuenow={task.progress} aria-valuemin={0} aria-valuemax={100}><div className={cx("h-full transition-all", task.status === "error" ? "bg-rose-500" : task.status === "done" ? "bg-emerald-500" : "bg-violet-500")} style={{ width: `${task.progress}%` }} /></div>
            <div className="mt-1.5 flex items-start justify-between gap-2"><p className="text-[10px] text-slate-400">分组：{task.groupName}</p>{task.status === "error" && <Button size="sm" variant="ghost" className="-my-1 h-7 px-2 text-rose-600 hover:bg-rose-50" onClick={() => void runUploads([task])}><RotateCcw className="h-3 w-3" />重试</Button>}</div>
            {task.error && <p className="mt-1.5 text-xs text-rose-500" role="alert">{task.error}</p>}
          </div>)}</div>
        </Card>}
      </> : <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800" role="status">回收站采用软删除：媒体记录被标记为已删除，物理文件不会被清除。点击恢复即可重新加入媒体库。</div>}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:flex-wrap xl:items-center">
          <SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder="搜索文件名" className="w-full xl:max-w-sm xl:flex-1" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:flex">
            <Select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} className="xl:w-32" aria-label="筛选媒体类型"><option value="">全部类型</option><option value="image">图片</option><option value="video">视频</option><option value="audio">音频</option><option value="attachment">附件</option></Select>
            <Select value={groupFilter} onChange={(event) => { const value = event.target.value; setGroupFilter(value); if (value) setUploadGroup(value); setPage(1); }} className="xl:w-36" aria-label="筛选媒体分组"><option value="">全部分组</option>{groupFilter && !groups.includes(groupFilter) && <option value={groupFilter}>{groupFilter}</option>}{groups.map((group) => <option key={group} value={group}>{group}</option>)}</Select>
            <Select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }} className="xl:w-32" aria-label="媒体排序方式"><option value="latest">最新上传</option><option value="oldest">最早上传</option><option value="name">名称排序</option><option value="size">大小排序</option></Select>
            <Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button>
          </div>
          {!trash && groupFilter && <Button variant="ghost" size="sm" onClick={() => { setRenamingGroup(groupFilter); setGroupName(groupFilter); setGroupRenameError(""); }}><Pencil className="h-3.5 w-3.5" />重命名分组</Button>}
        </div>

        {loading ? <LoadingState rows={7} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? <EmptyState
          title={trash ? "回收站为空" : hasFilters ? "没有找到媒体文件" : "媒体库还是空的"}
          description={trash ? (hasFilters ? "当前筛选条件下没有已删除的媒体。" : "删除的媒体会出现在这里，并可以随时恢复。") : hasFilters ? "调整搜索词、分组或文件类型后再试。" : "上传第一个文件，开始构建你的素材库。"}
          action={!trash && !hasFilters ? <Button onClick={() => inputRef.current?.click()}><UploadCloud className="h-4 w-4" />上传文件</Button> : undefined}
        /> : <>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)))} className="h-4 w-4 accent-violet-600" aria-label="选择当前页全部媒体" />全选本页</label>
            <span className="text-xs text-slate-400">已选 {selected.size} 项</span>
            {selected.size > 0 && <><Button size="sm" variant="secondary" onClick={() => void copySelected()}><Copy className="h-3.5 w-3.5" />批量复制链接</Button>{!trash && <Button size="sm" variant="danger" onClick={() => void openBatchDelete()}><Trash2 className="h-3.5 w-3.5" />批量删除</Button>}<Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>取消选择</Button></>}
          </div>
          <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">{items.map((media) => <article key={media.id} className={cx("group relative min-w-0 overflow-hidden rounded-xl border bg-white transition hover:border-violet-200 hover:shadow-md", selected.has(media.id) ? "border-violet-400 ring-2 ring-violet-100" : "border-slate-200")}>
            <input type="checkbox" checked={selected.has(media.id)} onChange={() => toggle(media.id)} className="absolute left-2 top-2 z-10 h-4 w-4 cursor-pointer accent-violet-600" aria-label={`选择 ${media.originalName}`} />
            <button className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-slate-100" onClick={() => setPreview(media)} aria-label={`预览 ${media.originalName}`}>
              {(media.type === "image" || media.mimeType.startsWith("image/")) ? <img src={media.thumbnail || media.url} alt={media.originalName} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" /> : (media.type === "video" || media.mimeType.startsWith("video/")) ? <FileVideo className="h-12 w-12 text-sky-400" /> : (media.type === "audio" || media.mimeType.startsWith("audio/")) ? <FileAudio className="h-12 w-12 text-violet-400" /> : <FileIcon className="h-12 w-12 text-slate-400" />}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/50 to-transparent px-2 pb-2 pt-6 text-left text-[10px] text-white opacity-0 transition group-hover:opacity-100">点击预览</span>
            </button>
            <div className="p-3">
              <p className="truncate text-xs font-medium text-slate-700" title={media.originalName}>{media.originalName}</p>
              <p className="mt-1 truncate text-[10px] text-slate-400" title={`分组：${media.groupName || "default"}`}>{media.groupName || "default"}{media.width && media.height ? ` · ${media.width}×${media.height}` : ""}</p>
              <p className="mt-1 text-[10px] text-slate-400">{formatBytes(media.size)} · {formatDate(trash && media.deletedAt ? media.deletedAt : media.createdAt, false)}</p>
              <div className="mt-2 flex justify-between gap-1">
                <button onClick={() => void copy(media)} className="rounded p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="复制链接" aria-label={`复制 ${media.originalName} 链接`}><Copy className="h-3.5 w-3.5" /></button>
                <button onClick={() => void openReferences(media)} className="rounded p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="检测引用" aria-label={`检测 ${media.originalName} 的引用`}><Link2 className="h-3.5 w-3.5" /></button>
                {trash ? <button disabled={restoringId === media.id} onClick={() => void restore(media)} className="rounded p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-50" title="恢复媒体" aria-label={`恢复 ${media.originalName}`}><RotateCcw className={cx("h-3.5 w-3.5", restoringId === media.id && "animate-spin")} /></button> : <>
                  <button onClick={() => { setRenaming(media); setName(media.originalName); }} className="rounded p-1.5 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="重命名" aria-label={`重命名 ${media.originalName}`}><Pencil className="h-3.5 w-3.5" /></button>
                  <button onClick={() => void beginDelete(media)} className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="移入回收站" aria-label={`删除 ${media.originalName}`}><Trash2 className="h-3.5 w-3.5" /></button>
                </>}
              </div>
            </div>
          </article>)}</div>
          <PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} />
        </>}
      </Card>

      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview?.originalName || "媒体预览"} description={preview ? `${preview.mimeType} · ${formatBytes(preview.size)} · ${formatDate(preview.createdAt)} · 分组 ${preview.groupName || "default"}` : undefined} size="lg">
        {preview && <div className="p-5"><div className="flex max-h-[55vh] min-h-48 items-center justify-center overflow-hidden rounded-xl bg-slate-950">{preview.mimeType.startsWith("image/") ? <img src={preview.url} alt={preview.originalName} className="max-h-[55vh] max-w-full object-contain" /> : preview.mimeType.startsWith("video/") ? <video src={preview.url} controls className="max-h-[55vh] w-full" /> : preview.mimeType.startsWith("audio/") ? <div className="flex w-full flex-col items-center gap-6 p-10"><FileAudio className="h-16 w-16 text-violet-300" /><audio src={preview.url} controls autoPlay className="w-full" /></div> : <FileIcon className="h-20 w-20 text-slate-400" />}</div><Field label="文件地址" className="mt-4"><div className="flex gap-2"><Input readOnly value={absoluteUrl(preview.url)} onFocus={(event) => event.target.select()} /><Button variant="secondary" onClick={() => void copy(preview)}><Copy className="h-4 w-4" />复制</Button></div></Field></div>}
      </Modal>

      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="重命名文件" description="仅修改展示名称，不会改变文件 URL。" size="sm">
        <form className="p-5" onSubmit={(event) => { event.preventDefault(); void rename(); }}><Field label="文件名称" required><Input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={180} required /></Field><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setRenaming(null)}>取消</Button><Button type="submit" loading={saving} disabled={!name.trim()}>保存名称</Button></div></form>
      </Modal>

      <Modal open={!!renamingGroup} onClose={() => { if (!saving) setRenamingGroup(null); }} title="重命名分组" description={renamingGroup ? `将“${renamingGroup}”分组中的全部媒体移到新分组；使用已有名称时会合并分组。` : undefined} size="sm">
        <form className="p-5" onSubmit={(event) => { event.preventDefault(); void renameGroup(); }}><Field label="新分组名称" hint="最多 80 个字符" required><Input autoFocus value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={80} required /></Field>{groupRenameError && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs leading-5 text-rose-600" role="alert">{groupRenameError}</p>}<div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" disabled={saving} onClick={() => setRenamingGroup(null)}>取消</Button><Button type="submit" loading={saving} disabled={!groupName.trim() || groupName.trim() === renamingGroup}>确认重命名</Button></div></form>
      </Modal>

      <Modal open={!!referenceTarget} onClose={() => { referenceRequest.current += 1; setReferenceTarget(null); }} title="媒体引用检测" description={referenceTarget ? `${referenceTarget.originalName}${referenceResult ? ` · 共 ${referenceResult.count} 处引用` : ""}` : undefined}>
        {referenceLoading ? <LoadingState rows={4} /> : referenceError ? <ErrorState message={referenceError} retry={() => { if (referenceTarget) void openReferences(referenceTarget); }} /> : referenceResult?.count ? <ul className="divide-y divide-slate-100 px-5">{referenceResult.references.map((reference, index) => <li key={`${reference.type}-${reference.id}-${reference.field}-${index}`} className="py-4"><div className="flex flex-wrap items-center gap-2"><Badge tone="violet">{reference.type}</Badge><span className="text-xs text-slate-400">字段：{reference.field}</span></div><p className="mt-2 break-words text-sm font-medium text-slate-700">{reference.title || reference.id}</p><p className="mt-1 break-all text-[10px] text-slate-400">ID：{reference.id}</p></li>)}</ul> : <div className="flex flex-col items-center px-6 py-14 text-center"><span className="rounded-full bg-emerald-50 p-3 text-emerald-600"><Check className="h-6 w-6" /></span><p className="mt-4 text-sm font-medium text-slate-700">未检测到引用</p><p className="mt-1 text-xs leading-5 text-slate-400">文章正文与封面、音乐、站点设置、附件、照片、相册、项目和馆藏中均未发现此文件地址。</p></div>}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => { deleteCheckRequest.current += 1; setDeleting(null); setDeleteChecking(false); }}
        onConfirm={remove}
        loading={saving || deleteChecking}
        title="移入媒体回收站"
        description={<div className="space-y-2"><p>确定删除 <strong>{deleting?.originalName}</strong> 吗？这是软删除，物理文件会保留，之后可在回收站恢复。</p>{deleteChecking ? <p className="text-violet-600">正在检测文章、封面、音乐、设置和附件等引用…</p> : deleteCheckError ? <p className="text-amber-600">引用检测失败：{deleteCheckError}。删除时服务端会再次校验。</p> : <p className={deletingReferences?.count ? "font-medium text-rose-600" : "text-emerald-600"}>{deletingReferences?.count ? `检测到 ${deletingReferences.count} 处引用：${Array.from(new Set(deletingReferences.references.map((reference) => reference.type))).join("、")}。继续后需要再次确认强制删除。` : "未检测到引用。"}</p>}</div>}
        confirmText={deletingReferences?.count ? "继续删除" : "移入回收站"}
      />
      <ConfirmDialog
        open={!!forceDeleting}
        onClose={() => setForceDeleting(null)}
        onConfirm={() => { if (forceDeleting) void deleteMedia(forceDeleting.media, true); }}
        loading={saving}
        title="二次确认：强制删除被引用媒体"
        description={<div className="space-y-2"><p><strong>{forceDeleting?.media.originalName}</strong> {forceDeleting?.count ? `仍被 ${forceDeleting.count} 处内容引用` : "仍存在内容引用"}。</p><p>强制操作只会将媒体软删除并移入回收站，不会物理删除文件。确定继续吗？</p></div>}
        confirmText="强制移入回收站"
      />

      <ConfirmDialog
        open={!!batchTargets}
        onClose={closeBatchDelete}
        onConfirm={confirmBatchDelete}
        loading={batchProcessing || batchChecking}
        title={`批量删除 ${batchTargets?.length || 0} 项媒体`}
        description={<div className="space-y-2"><p>所选媒体将逐项处理并移入回收站。这是软删除，物理文件会保留，可以恢复。</p>{batchChecking ? <p className="text-violet-600">正在逐项检测引用…</p> : <><p className={batchReferenceCount ? "font-medium text-rose-600" : "text-emerald-600"}>{batchReferenceCount ? `共检测到 ${batchReferenceCount} 处引用，涉及 ${batchReferencedFiles} 个文件；继续后需要二次确认。` : "当前未检测到引用。"}</p>{batchReferenceErrors > 0 && <p className="text-amber-600">{batchReferenceErrors} 项引用检测失败，服务端删除时会再次校验。</p>}</>}</div>}
        confirmText={batchReferenceCount ? "继续批量删除" : "确认批量删除"}
      />
      <ConfirmDialog
        open={!!batchForce}
        onClose={() => { if (!batchProcessing) setBatchForce(null); }}
        onConfirm={() => { if (batchForce) void executeBatchDelete(batchForce.targets, true, batchForce.merge); }}
        loading={batchProcessing}
        title="二次确认：批量强制删除"
        description={<div className="space-y-2"><p>将对 <strong>{batchForce?.targets.length || 0}</strong> 项媒体执行强制软删除。{batchForce?.count ? `首次检测共发现 ${batchForce.count} 处引用。` : "失败项中包含仍被引用的媒体。"}</p><p>操作不会物理删除文件，结果会逐项列出；确定继续吗？</p></div>}
        confirmText="强制移入回收站"
      />

      <Modal open={!!batchResults && !batchForce} onClose={() => { if (!batchProcessing) setBatchResults(null); }} title="批量删除结果" description={`共 ${batchResults?.length || 0} 项：成功 ${batchSuccessCount} 项，失败 ${batchFailedResults.length} 项。成功项已软删除，可在回收站恢复。`}>
        <div className="p-5">
          <div className="mb-4 flex flex-wrap gap-2"><Badge tone="green">成功 {batchSuccessCount}</Badge><Badge tone={batchFailedResults.length ? "red" : "slate"}>失败 {batchFailedResults.length}</Badge></div>
          <ul className="max-h-[50vh] space-y-2 overflow-y-auto">{batchResults?.map((result) => <li key={result.media.id} className={cx("rounded-xl border p-3", result.ok ? "border-emerald-100 bg-emerald-50/50" : "border-rose-100 bg-rose-50/50")}>
            <div className="flex items-start gap-3">{result.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}<div className="min-w-0 flex-1"><p className="break-words text-xs font-medium text-slate-700">{result.media.originalName}</p><p className={cx("mt-1 text-xs", result.ok ? "text-emerald-600" : "text-rose-600")}>{result.ok ? "已移入回收站" : result.error || "删除失败"}</p></div>{!result.ok && <Button size="sm" variant="secondary" disabled={batchProcessing} onClick={() => retryBatchRows([result])}><RotateCcw className="h-3 w-3" />重试</Button>}</div>
          </li>)}</ul>
          <div className="mt-5 flex flex-wrap justify-end gap-2">{batchFailedResults.length > 0 && <Button variant="secondary" disabled={batchProcessing} onClick={() => retryBatchRows(batchFailedResults)}><RotateCcw className="h-4 w-4" />重试全部失败项（{batchFailedResults.length}）</Button>}<Button disabled={batchProcessing} onClick={() => setBatchResults(null)}>完成</Button></div>
        </div>
      </Modal>
    </>
  );
}
