"use client";

import {
  ArrowLeft, Bold, BookMarked, Code2, Columns2, Download, Eye, FileClock, Heading2, ImagePlus,
  Italic, Link2, List, LoaderCircle, Maximize2, Minimize2, Pilcrow, Quote, Redo2, Save, Strikethrough,
  Table2, Upload, X,
} from "lucide-react";
import Link from "next/link";
import { ChangeEvent, ClipboardEvent, ComponentProps, DragEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { api, normalizeList, uploadFile } from "./api";
import { GalleryManager } from "./GalleryManager";
import { MarkdownCheatsheet } from "./MarkdownCheatsheet";
import { UploadedMedia } from "./UploadField";
import { CoverMedia } from "@/components/cover-media";
import { Badge, Button, Card, ConfirmDialog, Field, Input, LoadingState, Modal, PageHeader, SearchBox, Select, StatusBadge, Switch, Textarea, useToast } from "./ui";
import { contentStats, cx, errorMessage, formatDate, slugify } from "./utils";

interface PostForm {
  title: string; slug: string; excerpt: string; content: string; cover: string; status: string;
  publishedAt: string | null; scheduledAt: string; pinned: boolean; seoTitle: string; seoDescription: string;
  language: string; categoryId: string; tagIds: string[]; version: number;
}
interface Taxonomy { id: string; name: string; slug?: string; description?: string }
interface VersionRow { id: string; title: string; content: string; excerpt: string; version: number; createdAt: string }
interface StoredDraft { form: PostForm; savedAt: string }
type DiffRow = { type: "same" | "add" | "remove"; text: string };

function diffLines(before: string, after: string): DiffRow[] {
  const a = before.split("\n");
  const b = after.split("\n");
  if (a.length * b.length > 400_000) return [{ type: "same", text: "内容过长，已跳过逐行对比" }];
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { rows.push({ type: "same", text: a[i] }); i += 1; j += 1; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ type: "remove", text: a[i] }); i += 1; }
    else { rows.push({ type: "add", text: b[j] }); j += 1; }
  }
  while (i < a.length) { rows.push({ type: "remove", text: a[i] }); i += 1; }
  while (j < b.length) { rows.push({ type: "add", text: b[j] }); j += 1; }
  return rows;
}

const initialForm: PostForm = {
  title: "", slug: "", excerpt: "", content: "", cover: "", status: "draft", publishedAt: null,
  scheduledAt: "", pinned: false, seoTitle: "", seoDescription: "", language: "zh-CN", categoryId: "", tagIds: [], version: 1,
};

function localDateTime(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

const markdownComponents: NonNullable<ComponentProps<typeof ReactMarkdown>["components"]> = {
  h1: ({ children }) => <h1 className="mb-4 mt-7 text-2xl font-bold text-slate-900">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-3 mt-6 border-b border-slate-100 pb-2 text-xl font-bold text-slate-900">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-3 mt-5 text-lg font-semibold text-slate-800">{children}</h3>,
  p: ({ children }) => <p className="my-3 text-sm leading-7 text-slate-600">{children}</p>,
  a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer" className="text-violet-600 underline decoration-violet-200 underline-offset-4 hover:text-violet-700">{children}</a>,
  ul: ({ children }) => <ul className="my-4 list-disc space-y-1.5 pl-6 text-sm leading-7 text-slate-600">{children}</ul>,
  ol: ({ children }) => <ol className="my-4 list-decimal space-y-1.5 pl-6 text-sm leading-7 text-slate-600">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="my-5 border-l-4 border-violet-300 bg-violet-50/60 px-4 py-2 text-slate-500">{children}</blockquote>,
  code: ({ children, className }) => <code className={`rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-violet-700 ${className || ""}`}>{children}</code>,
  pre: ({ children }) => <pre className="my-5 overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm leading-6 text-slate-100 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">{children}</pre>,
  table: ({ children }) => <table className="my-5 w-full border-collapse text-left text-sm">{children}</table>,
  th: ({ children }) => <th className="border border-slate-200 bg-slate-100 px-3 py-2 font-medium text-slate-700">{children}</th>,
  td: ({ children }) => <td className="border border-slate-200 px-3 py-2 text-slate-600">{children}</td>,
  img: ({ src, alt }) => <img src={src} alt={alt || ""} className="my-5 h-auto max-w-full rounded-xl border border-slate-100" loading="lazy" />,
  hr: () => <hr className="my-7 border-slate-200" />,
};

export function PostEditor({ postId }: { postId?: string }) {
  const [form, setForm] = useState<PostForm>({ ...initialForm, tagIds: [] });
  const formRef = useRef(form);
  const dirtyRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [categories, setCategories] = useState<Taxonomy[]>([]);
  const [tags, setTags] = useState<Taxonomy[]>([]);
  const [loading, setLoading] = useState(!!postId);
  const [loadError, setLoadError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSaving, setAutoSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [localSaved, setLocalSaved] = useState<string | null>(null);
  const [saveError, setSaveError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [view, setView] = useState<"edit" | "split" | "preview">("split");
  const [fullscreen, setFullscreen] = useState(false);
  const [coverProgress, setCoverProgress] = useState<number | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [slugTouched, setSlugTouched] = useState(!!postId);
  const [storedDraft, setStoredDraft] = useState<StoredDraft | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [cheatOpen, setCheatOpen] = useState(false);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<VersionRow | null>(null);
  const [diffVersion, setDiffVersion] = useState<VersionRow | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const { toast } = useToast();
  const draftKey = `admin:post-draft:${postId || "new"}`;
  const stats = useMemo(() => contentStats(form.content), [form.content]);
  // 预览内容防抖：停止输入 280ms 后才重解析 Markdown，避免每次按键都全文重渲染/重新高亮导致卡顿
  const [previewContent, setPreviewContent] = useState("");
  const previewNode = useMemo(() => {
    if (!previewContent) return <p className="text-slate-400">正文预览将在这里显示。</p>;
    return (
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={markdownComponents}>
        {previewContent}
      </ReactMarkdown>
    );
  }, [previewContent]);

  useEffect(() => { formRef.current = form; }, [form]);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);

  const applyPost = useCallback((post: Record<string, unknown>) => {
    const rawTags = Array.isArray(post.tags) ? post.tags as Array<Record<string, unknown>> : [];
    const tagIds = Array.isArray(post.tagIds) ? post.tagIds as string[] : rawTags.map((tag) => String(tag.tagId || (tag.tag as Record<string, unknown>)?.id || tag.id || "")).filter(Boolean);
    setForm({
      title: String(post.title || ""), slug: String(post.slug || ""), excerpt: String(post.excerpt || ""),
      content: String(post.content || ""), cover: String(post.cover || ""), status: String(post.status || "draft"),
      publishedAt: post.publishedAt ? String(post.publishedAt) : null, scheduledAt: localDateTime(post.scheduledAt as string),
      pinned: Boolean(post.pinned), seoTitle: String(post.seoTitle || ""), seoDescription: String(post.seoDescription || ""),
      language: String(post.language || "zh-CN"), categoryId: String(post.categoryId || (post.category as Record<string, unknown>)?.id || ""),
      tagIds, version: Number(post.version || 1),
    });
    setPreviewContent(String(post.content || ""));
  }, []);

  const load = useCallback(async () => {
    setLoadError("");
    if (!postId) {
      const [categoryResult, tagResult] = await Promise.allSettled([
        api<unknown>("/categories?pageSize=100&sort=sort"),
        api<unknown>("/tags?pageSize=200&sort=sort"),
      ]);
      if (categoryResult.status === "fulfilled") setCategories(normalizeList(categoryResult.value.data));
      if (tagResult.status === "fulfilled") setTags(normalizeList(tagResult.value.data));
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        try {
          const draft = JSON.parse(raw) as StoredDraft;
          if (draft.form) { setForm({ ...initialForm, ...draft.form }); setDirty(true); setLocalSaved(draft.savedAt); setSlugTouched(Boolean(draft.form.slug)); }
        } catch { localStorage.removeItem(draftKey); }
      }
      setHydrated(true); setLoading(false); return;
    }
    setLoading(true);
    try {
      const [postResult, categoryResult, tagResult] = await Promise.allSettled([
        api<Record<string, unknown>>(`/posts/${postId}`),
        api<unknown>("/categories?pageSize=100&sort=sort"),
        api<unknown>("/tags?pageSize=200&sort=sort"),
      ]);
      if (postResult.status === "rejected") throw postResult.reason;
      applyPost(postResult.value.data);
      if (categoryResult.status === "fulfilled") setCategories(normalizeList(categoryResult.value.data));
      if (tagResult.status === "fulfilled") setTags(normalizeList(tagResult.value.data));
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        try { const draft = JSON.parse(raw) as StoredDraft; if (draft.form) setStoredDraft(draft); }
        catch { localStorage.removeItem(draftKey); }
      }
    } catch (reason) { setLoadError(errorMessage(reason)); }
    finally { setLoading(false); setHydrated(true); }
  }, [postId, draftKey, applyPost]);
  useEffect(() => { void load(); }, [load]);

  function update<K extends keyof PostForm>(key: K, value: PostForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDirty(true); setSaveError("");
    if (errors[key]) setErrors((current) => ({ ...current, [key]: "" }));
  }
  function changeTitle(value: string) {
    setForm((current) => ({ ...current, title: value, ...(!slugTouched ? { slug: slugify(value) } : {}) }));
    setDirty(true); setErrors((current) => ({ ...current, title: "" }));
  }

  useEffect(() => {
    if (!hydrated || !dirty) return;
    const timer = window.setTimeout(() => {
      const savedAt = new Date().toISOString();
      localStorage.setItem(draftKey, JSON.stringify({ form, savedAt } satisfies StoredDraft));
      setLocalSaved(savedAt);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [form, dirty, hydrated, draftKey]);

  // 预览防抖：输入时不立即重解析，停下来 280ms 再刷新预览，保证打字流畅
  useEffect(() => {
    const timer = window.setTimeout(() => setPreviewContent(form.content), 280);
    return () => window.clearTimeout(timer);
  }, [form.content]);

  useEffect(() => {
    if (!postId || !dirty || saving || form.status !== "draft" || !form.title.trim() || !form.content.trim()) return;
    const snapshot = { ...form, tagIds: [...form.tagIds] };
    const timer = window.setTimeout(async () => {
      setAutoSaving(true); setSaveError("");
      try {
        await api(`/posts/${postId}`, { method: "PATCH", body: JSON.stringify({ ...snapshot, scheduledAt: snapshot.scheduledAt ? new Date(snapshot.scheduledAt).toISOString() : null, readingTime: contentStats(snapshot.content).minutes, autosave: true }) });
        if (JSON.stringify(formRef.current) === JSON.stringify(snapshot)) {
          setDirty(false); localStorage.removeItem(draftKey); setLastSaved(new Date().toISOString());
        }
      } catch (reason) { setSaveError(`自动保存失败：${errorMessage(reason)}`); }
      finally { setAutoSaving(false); }
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [form, dirty, postId, saving, draftKey]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => { if (dirtyRef.current) { event.preventDefault(); event.returnValue = ""; } };
    const interceptLinks = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented) return;
      const anchor = (event.target as Element).closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.origin !== window.location.origin) return;
      if (!window.confirm("当前文章还有未保存的更改，确定离开吗？")) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", interceptLinks, true);
    return () => { window.removeEventListener("beforeunload", beforeUnload); document.removeEventListener("click", interceptLinks, true); };
  }, []);
  useEffect(() => {
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") setFullscreen(false); };
    if (fullscreen) window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [fullscreen]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!form.title.trim()) next.title = "请输入文章标题";
    if (!form.slug.trim()) next.slug = "请输入唯一链接标识";
    if (!form.content.trim()) next.content = "正文不能为空";
    if (form.status === "scheduled") {
      if (!form.scheduledAt) next.scheduledAt = "请选择定时发布时间";
      else if (new Date(form.scheduledAt).getTime() <= Date.now()) next.scheduledAt = "定时发布时间必须晚于当前时间";
    }
    if (form.seoTitle.length > 60) next.seoTitle = "SEO 标题建议不超过 60 个字符";
    if (form.seoDescription.length > 160) next.seoDescription = "SEO 描述不能超过 160 个字符";
    setErrors(next);
    if (Object.keys(next).length) { toast("请检查表单中的必填项", "error"); return false; }
    return true;
  }

  async function persist() {
    if (!validate()) return;
    setSaving(true); setSaveError("");
    const slug = form.slug.trim() || slugify(form.title);
    const payload = {
      ...form, title: form.title.trim(), slug, excerpt: form.excerpt.trim(), cover: form.cover || null,
      categoryId: form.categoryId || null, scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
      publishedAt: form.status === "published" ? form.publishedAt || new Date().toISOString() : form.publishedAt,
      readingTime: stats.minutes, autosave: false,
    };
    try {
      const response = await api<Record<string, unknown>>(postId ? `/posts/${postId}` : "/posts", { method: postId ? "PATCH" : "POST", body: JSON.stringify(payload) });
      setDirty(false); dirtyRef.current = false; localStorage.removeItem(draftKey); setLastSaved(new Date().toISOString());
      toast(postId ? "文章已保存" : "文章创建成功");
      if (!postId) {
        const id = String(response.data?.id || "");
        window.location.replace(id ? `/admin/posts/${id}` : "/admin/posts");
      } else if (response.data && response.data.title) applyPost(response.data);
    } catch (reason) { setSaveError(errorMessage(reason)); toast(errorMessage(reason), "error"); }
    finally { setSaving(false); }
  }

  function insertMarkdown(before: string, after = "", placeholder = "文本") {
    const textarea = textareaRef.current;
    if (!textarea) { update("content", `${form.content}${before}${placeholder}${after}`); return; }
    const start = textarea.selectionStart; const end = textarea.selectionEnd;
    const selected = form.content.slice(start, end) || placeholder;
    const next = `${form.content.slice(0, start)}${before}${selected}${after}${form.content.slice(end)}`;
    update("content", next);
    window.requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(start + before.length, start + before.length + selected.length); });
  }
  function insertCheat(code: string) {
    const textarea = textareaRef.current;
    const block = `\n\n${code}\n`;
    if (!textarea) { update("content", `${form.content}${block}`); setCheatOpen(false); return; }
    const pos = textarea.selectionStart;
    const next = `${form.content.slice(0, pos)}${block}${form.content.slice(pos)}`;
    update("content", next);
    setCheatOpen(false);
    window.requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(pos + block.length, pos + block.length); });
  }
  function insertAtCursor(block: string) {
    const textarea = textareaRef.current;
    if (!textarea) { update("content", `${form.content}${block}`); return; }
    const pos = textarea.selectionStart;
    const next = `${form.content.slice(0, pos)}${block}${form.content.slice(pos)}`;
    update("content", next);
    window.requestAnimationFrame(() => { textarea.focus(); textarea.setSelectionRange(pos + block.length, pos + block.length); });
  }
  function editorKeys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void persist(); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") { event.preventDefault(); insertMarkdown("**", "**", "加粗文本"); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "i") { event.preventDefault(); insertMarkdown("*", "*", "斜体文本"); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); insertMarkdown("[", "](https://)", "链接文本"); }
    if (event.key === "Tab") { event.preventDefault(); insertMarkdown("  ", "", ""); }
  }

  async function uploadImages(files: File[]) {
    const images = files.filter((file) => file.type.startsWith("image/"));
    if (!images.length) { toast("请粘贴或拖入图片文件", "error"); return; }
    if (images.some((file) => file.size > 10 * 1024 * 1024)) { toast("单张图片不能超过 10MB", "error"); return; }
    setImageUploading(true);
    try {
      const textarea = textareaRef.current;
      const selectionStart = textarea?.selectionStart ?? formRef.current.content.length;
      const selectionEnd = textarea?.selectionEnd ?? selectionStart;
      let nextContent = formRef.current.content;
      let offset = 0;
      for (const file of images) {
        const media = await uploadFile<UploadedMedia>(file, undefined, "/media");
        const markdown = `![${(media.originalName || file.name).replace(/[\[\]]/g, "")}](${media.url})`;
        nextContent = `${nextContent.slice(0, selectionStart + offset)}${markdown}\n${nextContent.slice(selectionEnd + offset)}`;
        offset += markdown.length + 1;
      }
      update("content", nextContent);
      textarea?.focus();
      toast(`已上传并插入 ${images.length} 张图片`);
    } catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setImageUploading(false); }
  }
  function pasteImage(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files);
    if (files.some((file) => file.type.startsWith("image/"))) { event.preventDefault(); void uploadImages(files); }
  }
  function dropImage(event: DragEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.dataTransfer.files);
    if (files.length) { event.preventDefault(); void uploadImages(files); }
  }
  async function uploadCover(file?: File) {
    if (!file) return;
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) { toast("封面仅支持图片或视频文件", "error"); return; }
    const maxMb = isVideo ? 80 : 10;
    if (file.size > maxMb * 1024 * 1024) { toast(`${isVideo ? "封面视频" : "封面图片"}不能超过 ${maxMb}MB`, "error"); return; }
    setCoverProgress(0);
    try { const media = await uploadFile<UploadedMedia>(file, setCoverProgress); update("cover", media.url); toast("封面上传成功"); }
    catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setCoverProgress(null); if (coverInputRef.current) coverInputRef.current.value = ""; }
  }

  async function openVersions() {
    if (!postId) return;
    setVersionsOpen(true); setVersionsLoading(true);
    try { const response = await api<unknown>(`/posts/${postId}/versions`); setVersions(normalizeList<VersionRow>(response.data)); }
    catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setVersionsLoading(false); }
  }
  async function restoreVersion() {
    if (!restoreTarget || !postId) return;
    setRestoring(true);
    try {
      const response = await api<Record<string, unknown>>(`/posts/${postId}/versions/${restoreTarget.id}/restore`, { method: "POST" });
      if (response.data?.title) applyPost(response.data);
      else setForm((current) => ({ ...current, title: restoreTarget.title, content: restoreTarget.content, excerpt: restoreTarget.excerpt, version: current.version + 1 }));
      setDirty(false); dirtyRef.current = false; localStorage.removeItem(draftKey); setRestoreTarget(null);
      toast(`已恢复到版本 ${restoreTarget.version}`); await openVersions();
    } catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setRestoring(false); }
  }
  function recoverDraft() {
    if (!storedDraft) return;
    setForm({ ...initialForm, ...storedDraft.form }); setDirty(true); setLocalSaved(storedDraft.savedAt); setStoredDraft(null); setPreviewContent(storedDraft.form.content || "");
    toast("已恢复此设备上的未保存草稿", "info");
  }
  function discardDraft() { localStorage.removeItem(draftKey); setStoredDraft(null); }

  const tools = [
    { label: "加粗 Ctrl+B", icon: Bold, before: "**", after: "**", placeholder: "加粗文本" },
    { label: "斜体 Ctrl+I", icon: Italic, before: "*", after: "*", placeholder: "斜体文本" },
    { label: "删除线", icon: Strikethrough, before: "~~", after: "~~", placeholder: "删除文本" },
    { label: "二级标题", icon: Heading2, before: "\n## ", after: "\n", placeholder: "标题" },
    { label: "引用", icon: Quote, before: "\n> ", after: "\n", placeholder: "引用内容" },
    { label: "无序列表", icon: List, before: "\n- ", after: "\n", placeholder: "列表项" },
    { label: "行内代码", icon: Code2, before: "`", after: "`", placeholder: "code" },
    { label: "链接 Ctrl+K", icon: Link2, before: "[", after: "](https://)", placeholder: "链接文本" },
    { label: "图片", icon: ImagePlus, before: "![", after: "](图片地址)", placeholder: "图片描述" },
    { label: "表格", icon: Table2, before: "\n| 列一 | 列二 |\n| --- | --- |\n| ", after: " | 内容 |\n", placeholder: "内容" },
  ];

  if (loading) return <Card><LoadingState rows={10} /></Card>;
  if (loadError) return <Card><div className="p-10 text-center"><p className="text-rose-600">{loadError}</p><Button className="mt-4" variant="secondary" onClick={() => void load()}>重新加载</Button><Link href="/admin/posts" className="ml-2 text-sm text-slate-500">返回列表</Link></div></Card>;

  return (
    <div className={cx(fullscreen && "fixed inset-0 z-[80] overflow-y-auto bg-[#f6f7fb] p-4 sm:p-6")}>
      <PageHeader title={postId ? "编辑文章" : "新建文章"} description={postId ? `当前版本 v${form.version} · 修改将记录到版本历史` : "让灵感落在字里行间，草稿会自动保存在此设备。"} actions={<><Link href="/admin/posts" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-600 hover:bg-slate-50"><ArrowLeft className="h-4 w-4" />返回列表</Link>{postId && <a href={`/api/v1/posts/${postId}/export`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-600 transition hover:bg-slate-50"><Download className="h-4 w-4" />导出 MD</a>}{postId && <Button variant="secondary" onClick={() => void openVersions()}><FileClock className="h-4 w-4" />版本历史</Button>}<Button loading={saving} disabled={autoSaving} onClick={() => void persist()}><Save className="h-4 w-4" />{form.status === "published" ? "保存并发布" : "保存文章"}</Button></>} />
      {storedDraft && <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 sm:flex-row sm:items-center" role="status"><FileClock className="h-5 w-5 shrink-0" /><span className="flex-1">发现 {formatDate(storedDraft.savedAt)} 保存的本地草稿，可能包含尚未同步的修改。</span><div className="flex gap-2"><Button size="sm" variant="secondary" onClick={discardDraft}>忽略</Button><Button size="sm" onClick={recoverDraft}>恢复草稿</Button></div></div>}
      {saveError && <div className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{saveError}</div>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card className="p-5"><Field label="文章标题" required error={errors.title}><Input value={form.title} onChange={(event) => changeTitle(event.target.value)} placeholder="为这篇文章写一个标题…" className="h-12 text-lg font-medium" maxLength={120} aria-invalid={!!errors.title} /></Field><div className="mt-4 grid gap-4 sm:grid-cols-[1fr_160px]"><Field label="固定链接" required error={errors.slug}><div className="flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100"><span className="pl-3 text-xs text-slate-400">/posts/</span><input value={form.slug} onChange={(event) => { setSlugTouched(true); update("slug", slugify(event.target.value)); }} className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm outline-none" aria-label="固定链接" aria-invalid={!!errors.slug} /></div></Field><Field label="语言"><Select value={form.language} onChange={(event) => update("language", event.target.value)}><option value="zh-CN">简体中文</option><option value="zh-TW">繁體中文</option><option value="en">English</option><option value="ja">日本語</option></Select></Field></div></Card>

          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-3 py-2.5 lg:flex-row lg:items-center">
              <div className="flex flex-1 gap-0.5 overflow-x-auto pb-1 lg:pb-0" role="toolbar" aria-label="Markdown 编辑工具">{tools.map((tool) => <button key={tool.label} type="button" onClick={() => insertMarkdown(tool.before, tool.after, tool.placeholder)} className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-violet-600 hover:shadow-sm" title={tool.label} aria-label={tool.label}><tool.icon className="h-4 w-4" /></button>)}<span className="mx-1 my-2 w-px shrink-0 bg-slate-200" /><label className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs text-slate-500 hover:bg-white hover:text-violet-600"><Upload className="h-4 w-4" />插图<input type="file" accept="image/*" multiple className="sr-only" onChange={(event) => { void uploadImages(Array.from(event.target.files || [])); event.target.value = ""; }} /></label><button type="button" onClick={() => setCheatOpen(true)} className="flex shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 transition hover:bg-white hover:text-violet-600" aria-label="Markdown 速查"><BookMarked className="h-4 w-4" /><span className="hidden sm:inline">速查</span></button></div>
              <div className="flex shrink-0 items-center gap-1"><div className="flex rounded-lg bg-slate-200/60 p-0.5">{([{ key: "edit", label: "编辑", icon: Pilcrow }, { key: "split", label: "分栏", icon: Columns2 }, { key: "preview", label: "预览", icon: Eye }] as const).map((item) => <button key={item.key} onClick={() => setView(item.key)} className={cx("flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs transition", view === item.key ? "bg-white text-violet-700 shadow-sm" : "text-slate-500")} aria-pressed={view === item.key}><item.icon className="h-3.5 w-3.5" /><span className="hidden sm:inline">{item.label}</span></button>)}</div><button onClick={() => setFullscreen((value) => !value)} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-violet-600" aria-label={fullscreen ? "退出全屏" : "全屏编辑"}>{fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button></div>
            </div>
            <div className={cx("grid min-h-[620px]", view === "split" && "lg:grid-cols-2")}>
              {view !== "preview" && <div className={cx("relative min-w-0", view === "split" && "border-r border-slate-100")}><textarea ref={textareaRef} value={form.content} onChange={(event) => update("content", event.target.value)} onKeyDown={editorKeys} onPaste={pasteImage} onDrop={dropImage} onDragOver={(event) => event.preventDefault()} placeholder="开始使用 Markdown 创作…&#10;&#10;支持粘贴或拖拽图片上传，Ctrl + S 快速保存。" className="h-full min-h-[620px] w-full resize-y bg-white p-5 font-mono text-sm leading-7 text-slate-700 outline-none placeholder:text-slate-300" aria-label="Markdown 正文" aria-invalid={!!errors.content} />{imageUploading && <div className="absolute inset-x-4 bottom-4 flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm text-white shadow-lg"><LoaderCircle className="h-4 w-4 animate-spin" />正在上传并插入图片…</div>}</div>}
              {view !== "edit" && <div className="min-w-0 bg-slate-50/50 p-5"><div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-3 text-xs font-medium uppercase tracking-wider text-slate-400"><Eye className="h-4 w-4" />实时预览</div><article className="prose prose-slate prose-sm max-w-none prose-pre:rounded-xl prose-pre:bg-slate-900 prose-img:rounded-xl">{previewNode}</article></div>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-xs text-slate-400"><span>{stats.words.toLocaleString()} 字 · 预计阅读 {stats.minutes} 分钟{errors.content && <span className="ml-2 text-rose-600">{errors.content}</span>}</span><span className={cx(saveError && "text-rose-500")}>{autoSaving ? "正在自动保存草稿…" : dirty ? `有未保存更改${localSaved ? ` · 本地已保存 ${formatDate(localSaved)}` : ""}` : lastSaved ? `已保存 ${formatDate(lastSaved)}` : "所有更改已保存"}</span></div>
          </Card>
          <Card className="p-5"><Field label="文章摘要" hint={`${form.excerpt.length}/300`}><Textarea value={form.excerpt} onChange={(event) => update("excerpt", event.target.value)} rows={4} maxLength={300} placeholder="用于列表、分享和搜索结果的简短摘要；留空时由系统根据正文生成。" /></Field></Card>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-24">
          <Card className="p-5"><h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800"><Save className="h-4 w-4 text-violet-500" />发布设置</h2><div className="space-y-4"><Field label="内容状态"><Select value={form.status} onChange={(event) => update("status", event.target.value)}><option value="draft">保存为草稿</option><option value="published">立即发布</option><option value="scheduled">定时发布</option></Select></Field>{form.status === "scheduled" && <Field label="发布时间" required error={errors.scheduledAt}><Input type="datetime-local" value={form.scheduledAt} onChange={(event) => update("scheduledAt", event.target.value)} aria-invalid={!!errors.scheduledAt} /></Field>}<div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-3"><div><p className="text-sm font-medium text-slate-700">置顶文章</p><p className="mt-0.5 text-xs text-slate-400">在站点文章列表优先显示</p></div><Switch checked={form.pinned} onChange={(value) => update("pinned", value)} label="置顶文章" /></div>{form.status === "published" && form.slug && <Link href={`/posts/${form.slug}`} target="_blank" className="flex items-center justify-center gap-2 text-xs text-violet-600 hover:text-violet-700">查看已发布文章<ArrowLeft className="h-3.5 w-3.5 rotate-180" /></Link>}</div></Card>
          <Card className="p-5"><h2 className="mb-4 text-sm font-semibold text-slate-800">封面图片</h2><input ref={coverInputRef} type="file" accept="image/*,video/*" className="sr-only" onChange={(event: ChangeEvent<HTMLInputElement>) => void uploadCover(event.target.files?.[0])} />{form.cover ? <div className="relative overflow-hidden rounded-xl border border-slate-200"><CoverMedia src={form.cover} alt="文章封面预览" className="aspect-video w-full object-cover" hoverPlay /><button onClick={() => update("cover", "")} className="absolute right-2 top-2 rounded-lg bg-slate-950/60 p-1.5 text-white backdrop-blur hover:bg-rose-600" aria-label="移除封面"><X className="h-4 w-4" /></button></div> : <button onClick={() => coverInputRef.current?.click()} onDrop={(event) => { event.preventDefault(); void uploadCover(event.dataTransfer.files[0]); }} onDragOver={(event) => event.preventDefault()} className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-500"><ImagePlus className="mb-2 h-7 w-7" /><span className="text-xs">点击或拖拽上传封面</span><span className="mt-1 text-[10px]">图片 / GIF / WebP 动图 / MP4 视频，图片 10MB · 视频 80MB</span></button>}{coverProgress !== null && <div className="mt-3"><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-violet-500" style={{ width: `${coverProgress}%` }} /></div><p className="mt-1 text-xs text-slate-400">上传中 {coverProgress}%</p></div>}<Input value={form.cover} onChange={(event) => update("cover", event.target.value)} placeholder="或粘贴图片 URL" className="mt-3 text-xs" aria-label="封面图片地址" /></Card>
          <Card className="p-5"><Field label="文章分类"><Select value={form.categoryId} onChange={(event) => update("categoryId", event.target.value)}><option value="">未分类</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select></Field><div className="mt-5"><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium text-slate-700">文章标签</span><Badge tone="violet">已选 {form.tagIds.length}</Badge></div><SearchBox value={tagSearch} onChange={setTagSearch} placeholder="筛选标签" /><div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto">{tags.filter((tag) => tag.name.toLowerCase().includes(tagSearch.toLowerCase())).map((tag) => { const checked = form.tagIds.includes(tag.id); return <button key={tag.id} type="button" aria-pressed={checked} onClick={() => update("tagIds", checked ? form.tagIds.filter((id) => id !== tag.id) : [...form.tagIds, tag.id])} className={cx("rounded-full border px-3 py-1.5 text-xs transition", checked ? "border-violet-500 bg-violet-50 text-violet-700" : "border-slate-200 text-slate-500 hover:border-violet-300")}>#{tag.name}</button>; })}{tags.length === 0 && <p className="text-xs text-slate-400">暂无标签，可先在标签管理中创建。</p>}</div></div></Card>
          <Card className="p-5"><h2 className="mb-4 text-sm font-semibold text-slate-800">搜索引擎优化</h2><div className="space-y-4"><Field label="SEO 标题" hint={`${form.seoTitle.length}/60`} error={errors.seoTitle}><Input value={form.seoTitle} onChange={(event) => update("seoTitle", event.target.value)} maxLength={80} placeholder="留空则使用文章标题" /></Field><Field label="SEO 描述" hint={`${form.seoDescription.length}/160`} error={errors.seoDescription}><Textarea value={form.seoDescription} onChange={(event) => update("seoDescription", event.target.value)} rows={4} maxLength={200} placeholder="简要描述页面内容，提升搜索展示效果" /></Field></div></Card>
          <GalleryManager postId={postId} onInsert={(marker) => insertAtCursor(marker)} />
        </aside>
      </div>

      <Modal open={versionsOpen} onClose={() => { setVersionsOpen(false); setDiffVersion(null); }} title="文章版本历史" description="每次保存都会生成可追溯的内容版本，恢复操作将创建一个新版本。" size="lg"><div className="p-5">{versionsLoading ? <LoadingState rows={4} /> : versions.length === 0 ? <div className="py-10 text-center text-sm text-slate-400">暂无历史版本</div> : <div className="space-y-3">{versions.map((version) => <details key={version.id} className="group rounded-xl border border-slate-200 open:border-violet-200 open:bg-violet-50/20"><summary className="flex cursor-pointer list-none items-center gap-3 p-4"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600 group-open:bg-violet-100 group-open:text-violet-700">v{version.version}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-700">{version.title || "无标题"}</span><span className="mt-0.5 block text-xs text-slate-400">{formatDate(version.createdAt)} · {contentStats(version.content).words} 字</span></span><StatusBadge status={version.version === form.version ? "active" : "历史"} /><Button size="sm" variant="ghost" onClick={(event) => { event.preventDefault(); setDiffVersion(diffVersion?.id === version.id ? null : version); }}><Columns2 className="h-3.5 w-3.5" />{diffVersion?.id === version.id ? "收起对比" : "对比当前"}</Button><Button size="sm" variant="secondary" onClick={(event) => { event.preventDefault(); setRestoreTarget(version); }}><Redo2 className="h-3.5 w-3.5" />恢复</Button></summary><div className="border-t border-slate-100 p-4"><p className="mb-3 text-sm text-slate-500">{version.excerpt || "无摘要"}</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-mono text-xs leading-6 text-slate-600">{version.content}</pre>{diffVersion?.id === version.id && (() => { const rows = diffLines(version.content, form.content); const added = rows.filter((row) => row.type === "add").length; const removed = rows.filter((row) => row.type === "remove").length; return <div className="mt-3 overflow-hidden rounded-xl border border-slate-200"><div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500"><span className="font-medium">与当前编辑内容对比</span><span className="text-emerald-600">+{added}</span><span className="text-rose-600">-{removed}</span><span className="ml-auto text-slate-400">v{version.version} → 当前</span></div><ul className="max-h-72 overflow-auto p-3 font-mono text-xs leading-6">{rows.map((row, index) => <li key={index} className={row.type === "add" ? "bg-emerald-50 text-emerald-700" : row.type === "remove" ? "bg-rose-50 text-rose-600 line-through decoration-rose-300" : "text-slate-500"}>{row.type === "add" ? "+ " : row.type === "remove" ? "- " : "  "}{row.text || " "}</li>)}</ul></div>; })()}</div></details>)}</div>}</div></Modal>
      <ConfirmDialog open={!!restoreTarget} onClose={() => setRestoreTarget(null)} onConfirm={() => void restoreVersion()} loading={restoring} danger={false} title={`恢复到版本 ${restoreTarget?.version || ""}`} description="当前已发布内容将被该历史版本替换。系统会保留当前版本，你仍可再次恢复。确定继续吗？" confirmText="确认恢复" />
      <Modal open={cheatOpen} onClose={() => setCheatOpen(false)} title="Markdown 语法速查" description="常用写法与实时渲染效果，点击「插入」可放进正文。" size="xl"><div className="p-5"><MarkdownCheatsheet onInsert={insertCheat} /></div></Modal>
    </div>
  );
}
