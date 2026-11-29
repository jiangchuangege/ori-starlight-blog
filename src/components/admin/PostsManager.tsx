"use client";

import { ArchiveRestore, Copy, Download, Edit3, Eye, FilePlus2, FileUp, FolderInput, Pin, PinOff, Plus, Send, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, normalizeList, Pagination, queryString } from "./api";
import { ExternalImportModal } from "./ExternalImportModal";
import { MarkdownImportModal } from "./MarkdownImportModal";
import { CoverMedia } from "@/components/cover-media";
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, StatusBadge, useToast } from "./ui";
import { cx, errorMessage, formatDate } from "./utils";

interface PostRow {
  id: string;
  title: string;
  slug: string;
  excerpt?: string;
  content?: string;
  cover?: string;
  status: string;
  publishedAt?: string;
  scheduledAt?: string;
  deletedAt?: string;
  pinned: boolean;
  views: number;
  likes?: number;
  readingTime?: number;
  seoTitle?: string;
  seoDescription?: string;
  language?: string;
  categoryId?: string;
  category?: { id: string; name: string };
  tags?: Array<{ id?: string; tagId?: string; tag?: { id: string; name: string }; name?: string }>;
  createdAt: string;
  updatedAt: string;
}

type ActionType = "delete" | "publish" | "pin" | "draft" | "restore" | "export";
type ConfirmAction = { type: ActionType; ids: string[] } | null;
type OperationResult = {
  action: ActionType;
  succeeded: number;
  failed: number;
  message: string;
  results: Array<{ id: string; ok: boolean; message: string; retryable: boolean }>;
};

const actionLabels: Record<ActionType, string> = {
  delete: "移入回收站",
  publish: "发布",
  pin: "置顶",
  draft: "撤回",
  restore: "恢复",
  export: "导出 Markdown",
};

export function PostsManager() {
  const params = useSearchParams();
  const [items, setItems] = useState<PostRow[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [role, setRole] = useState("");
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 12, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(params.get("search") || "");
  const [search, setSearch] = useState(params.get("search") || "");
  const [status, setStatus] = useState(params.get("status") || "");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [action, setAction] = useState<ConfirmAction>(null);
  const [processing, setProcessing] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [externalImportOpen, setExternalImportOpen] = useState(false);
  const [operationResult, setOperationResult] = useState<OperationResult | null>(null);
  const [permanentPost, setPermanentPost] = useState<PostRow | null>(null);
  const [confirmTitle, setConfirmTitle] = useState("");
  const { toast } = useToast();
  const isAdmin = role === "admin";
  const trashView = status === "trash";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api<unknown>(`/posts${queryString({ page, pageSize: 12, search, status, categoryId: category, sort: "latest" })}`);
      const list = normalizeList<PostRow>(response.data);
      setItems(list);
      if (response.pagination) setPagination(response.pagination);
      else setPagination((current) => ({ ...current, page, total: list.length, totalPages: 1 }));
      setSelected(new Set());
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [page, search, status, category]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void api<unknown>("/categories?pageSize=100&sort=sort").then((response) => setCategories(normalizeList(response.data))).catch(() => undefined);
    void api<{ role: string }>("/auth/me").then((response) => setRole(response.data.role)).catch(() => undefined);
  }, []);

  const selectedIds = useMemo(() => Array.from(selected), [selected]);
  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function duplicate(post: PostRow) {
    try {
      const suffix = Date.now().toString(36);
      const source = post.content !== undefined ? post : (await api<PostRow>(`/posts/${post.id}`)).data;
      await api("/posts", {
        method: "POST",
        body: JSON.stringify({
          title: `${source.title}（副本）`,
          slug: `${source.slug}-copy-${suffix}`,
          excerpt: source.excerpt || "",
          content: source.content || "",
          cover: source.cover || null,
          status: "draft",
          pinned: false,
          categoryId: source.categoryId || null,
          seoTitle: source.seoTitle || null,
          seoDescription: source.seoDescription || null,
          language: source.language || "zh-CN",
          tagIds: (source.tags || []).map((tag) => tag.tagId || tag.tag?.id || tag.id).filter(Boolean),
        }),
      });
      toast("已创建文章副本");
      await load();
    } catch (reason) {
      toast(errorMessage(reason), "error");
    }
  }

  async function exportPosts(ids: string[]): Promise<OperationResult> {
    const results: OperationResult["results"] = [];
    for (const id of [...new Set(ids)]) {
      const post = items.find((item) => item.id === id);
      try {
        const response = await fetch(`/api/v1/posts/${id}/export`, { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) {
          const body = await response.json().catch(() => null) as { message?: string } | null;
          results.push({ id, ok: false, message: body?.message || `导出失败（${response.status}）`, retryable: response.status >= 500 });
          continue;
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${post?.slug || id}.md`;
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
        results.push({ id, ok: true, message: "已生成含 frontmatter 的 Markdown 文件", retryable: false });
        await new Promise((resolve) => window.setTimeout(resolve, 150));
      } catch {
        results.push({ id, ok: false, message: "网络中断，文件未下载", retryable: true });
      }
    }
    const succeeded = results.filter((item) => item.ok).length;
    const failed = results.length - succeeded;
    return { action: "export", results, succeeded, failed, message: failed ? `成功导出 ${succeeded} 篇，失败 ${failed} 篇` : `已请求下载 ${succeeded} 个 Markdown 文件；若浏览器拦截多个下载，请允许本站多个文件下载` };
  }

  async function runAction() {
    if (!action) return;
    setProcessing(true);
    try {
      let result: OperationResult;
      if (action.type === "export") {
        result = await exportPosts(action.ids);
      } else if (action.type === "restore") {
        const results: OperationResult["results"] = [];
        for (const id of [...new Set(action.ids)]) {
          try {
            await api(`/posts/${id}/restore`, { method: "POST" });
            results.push({ id, ok: true, message: "已恢复为草稿", retryable: false });
          } catch (reason) {
            results.push({ id, ok: false, message: errorMessage(reason), retryable: true });
          }
        }
        const succeeded = results.filter((item) => item.ok).length;
        const failed = results.length - succeeded;
        result = { action: action.type, results, succeeded, failed, message: failed ? `成功恢复 ${succeeded} 篇，失败 ${failed} 篇` : `已恢复 ${succeeded} 篇文章为草稿` };
      } else {
        const response = await api<Omit<OperationResult, "action">>("/posts/bulk", {
          method: "POST",
          body: JSON.stringify({ ids: action.ids, action: action.type }),
        });
        result = { ...response.data, action: action.type };
      }
      toast(result.message, result.failed ? "info" : "success");
      if (result.failed) setOperationResult(result);
      setAction(null);
      await load();
    } catch (reason) {
      toast(errorMessage(reason), "error");
    } finally {
      setProcessing(false);
    }
  }

  async function togglePin(post: PostRow) {
    try {
      await api(`/posts/${post.id}`, { method: "PATCH", body: JSON.stringify({ pinned: !post.pinned }) });
      toast(post.pinned ? "已取消置顶" : "文章已置顶");
      await load();
    } catch (reason) {
      toast(errorMessage(reason), "error");
    }
  }

  async function removePermanently() {
    if (!permanentPost || confirmTitle !== permanentPost.title) return;
    setProcessing(true);
    try {
      await api(`/posts/${permanentPost.id}/permanent`, { method: "DELETE", body: JSON.stringify({ confirmTitle }) });
      toast("文章已彻底删除，此操作已写入审计日志");
      setPermanentPost(null);
      setConfirmTitle("");
      await load();
    } catch (reason) {
      toast(errorMessage(reason), "error");
    } finally {
      setProcessing(false);
    }
  }

  const postTitle = (id: string) => items.find((item) => item.id === id)?.title || id;
  const retryableIds = operationResult?.results.filter((item) => !item.ok && item.retryable).map((item) => item.id) || [];

  return (
    <>
      <PageHeader
        title="文章管理"
        description="组织创作、审核、发布计划、外部迁移与回收站内容。"
        actions={<>
          <button onClick={() => setExternalImportOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 shadow-sm transition hover:border-violet-200 hover:text-violet-700"><FolderInput className="h-4 w-4" />外部平台导入</button>
          <button onClick={() => setImportOpen(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 shadow-sm transition hover:border-violet-200 hover:text-violet-700"><FileUp className="h-4 w-4" />导入 MD</button>
          <Link href="/admin/posts/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-violet-700"><Plus className="h-4 w-4" />新建文章</Link>
        </>}
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center">
          <SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder="搜索标题、摘要或正文" className="w-full xl:max-w-sm" />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="筛选文章状态" className="sm:w-32">
              <option value="">全部状态</option>
              <option value="published">已发布</option>
              <option value="draft">草稿</option>
              <option value="pending">待审核</option>
              <option value="scheduled">定时发布</option>
              <option value="withdrawn">已撤回</option>
              <option value="trash">回收站</option>
            </Select>
            <Select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }} aria-label="筛选文章分类" className="sm:w-36">
              <option value="">全部分类</option>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
          </div>
          <Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button>
          {selected.size > 0 && <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
            <span className="text-xs text-slate-500">已选 {selected.size} 项</span>
            {trashView ? <Button size="sm" variant="secondary" onClick={() => setAction({ type: "restore", ids: selectedIds })}><ArchiveRestore className="h-3.5 w-3.5" />恢复</Button> : <>
              {isAdmin && <Button size="sm" variant="secondary" onClick={() => setAction({ type: "publish", ids: selectedIds })}><Send className="h-3.5 w-3.5" />发布</Button>}
              {isAdmin && <Button size="sm" variant="secondary" onClick={() => setAction({ type: "draft", ids: selectedIds })}><Undo2 className="h-3.5 w-3.5" />撤回</Button>}
              {isAdmin && <Button size="sm" variant="secondary" onClick={() => setAction({ type: "pin", ids: selectedIds })}><Pin className="h-3.5 w-3.5" />置顶</Button>}
              <Button size="sm" variant="secondary" onClick={() => setAction({ type: "export", ids: selectedIds })}><Download className="h-3.5 w-3.5" />导出 MD</Button>
              <Button size="sm" variant="danger" onClick={() => setAction({ type: "delete", ids: selectedIds })}><Trash2 className="h-3.5 w-3.5" />移入回收站</Button>
            </>}
          </div>}
        </div>
        {loading ? <LoadingState rows={8} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? (
          <EmptyState
            title={search || status || category ? "没有匹配的文章" : "还没有文章"}
            description={trashView ? "回收站为空；被删除的文章会先保留在这里。" : search || status || category ? "调整关键词或筛选条件后再试。" : "从一个标题开始，记录你的灵感与故事。"}
            action={!search && !status && !category && <Link href="/admin/posts/new"><Button><FilePlus2 className="h-4 w-4" />写第一篇</Button></Link>}
          />
        ) : <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-slate-50/80 text-xs text-slate-500"><tr><th className="w-12 px-4 py-3"><input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)))} className="h-4 w-4 rounded border-slate-300 accent-violet-600" aria-label="选择当前页全部文章" /></th><th className="px-3 py-3 font-medium">文章</th><th className="px-3 py-3 font-medium">状态</th><th className="px-3 py-3 font-medium">分类</th><th className="px-3 py-3 font-medium">数据</th><th className="px-3 py-3 font-medium">更新时间</th><th className="px-4 py-3 text-right font-medium">操作</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{items.map((post) => <tr key={post.id} className={cx("group transition hover:bg-slate-50/70", selected.has(post.id) && "bg-violet-50/40")}>
                <td className="px-4 py-4"><input type="checkbox" checked={selected.has(post.id)} onChange={() => toggle(post.id)} className="h-4 w-4 accent-violet-600" aria-label={`选择文章 ${post.title}`} /></td>
                <td className="max-w-md px-3 py-4"><div className="flex items-center gap-3">{post.cover ? <CoverMedia src={post.cover} alt="" static className="h-12 w-16 shrink-0 rounded-lg object-cover" /> : <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-300"><FilePlus2 className="h-5 w-5" /></div>}<div className="min-w-0">{trashView ? <span className="block truncate text-sm font-medium text-slate-800">{post.title}</span> : <Link href={`/admin/posts/${post.id}`} className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-800 hover:text-violet-600">{post.pinned && <Pin className="h-3.5 w-3.5 shrink-0 fill-violet-500 text-violet-500" />}{post.title}</Link>}<p className="mt-1 truncate text-xs text-slate-400">/{post.slug}</p></div></div></td>
                <td className="px-3 py-4"><StatusBadge status={post.deletedAt ? "trash" : post.status} />{post.status === "scheduled" && post.scheduledAt && <p className="mt-1 text-[10px] text-slate-400">{formatDate(post.scheduledAt)}</p>}</td>
                <td className="px-3 py-4 text-sm text-slate-500">{post.category?.name || "未分类"}</td>
                <td className="px-3 py-4"><span className="flex items-center gap-1 text-xs text-slate-500"><Eye className="h-3.5 w-3.5" />{post.views || 0}</span></td>
                <td className="px-3 py-4 text-xs text-slate-400">{formatDate(post.updatedAt)}</td>
                <td className="px-4 py-4"><div className="flex justify-end gap-0.5">{trashView ? <>
                  <button onClick={() => setAction({ type: "restore", ids: [post.id] })} className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="恢复为草稿" aria-label={`恢复 ${post.title}`}><ArchiveRestore className="h-4 w-4" /></button>
                  {isAdmin && <button onClick={() => { setPermanentPost(post); setConfirmTitle(""); }} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="彻底删除" aria-label={`彻底删除 ${post.title}`}><Trash2 className="h-4 w-4" /></button>}
                </> : <>
                  <Link href={`/admin/posts/${post.id}`} className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="编辑" aria-label={`编辑 ${post.title}`}><Edit3 className="h-4 w-4" /></Link>
                  {isAdmin && <button onClick={() => togglePin(post)} className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title={post.pinned ? "取消置顶" : "置顶"} aria-label={post.pinned ? `取消置顶 ${post.title}` : `置顶 ${post.title}`}>{post.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}</button>}
                  <button onClick={() => void duplicate(post)} className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="创建副本" aria-label={`复制 ${post.title}`}><Copy className="h-4 w-4" /></button>
                  <a href={`/api/v1/posts/${post.id}/export`} download className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-violet-600" title="导出含 frontmatter 的 Markdown" aria-label={`导出 ${post.title}`}><Download className="h-4 w-4" /></a>
                  <button onClick={() => setAction({ type: "delete", ids: [post.id] })} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="移入回收站" aria-label={`删除 ${post.title}`}><Trash2 className="h-4 w-4" /></button>
                </>}</div></td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">{items.map((post) => <article key={post.id} className="p-4">
            <div className="flex items-start gap-3"><input type="checkbox" checked={selected.has(post.id)} onChange={() => toggle(post.id)} className="mt-1 h-4 w-4 accent-violet-600" aria-label={`选择文章 ${post.title}`} /><div className="min-w-0 flex-1">{trashView ? <span className="font-medium text-slate-800">{post.title}</span> : <Link href={`/admin/posts/${post.id}`} className="font-medium text-slate-800">{post.title}</Link>}<div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge status={post.deletedAt ? "trash" : post.status} /><span className="text-xs text-slate-400">{post.category?.name || "未分类"}</span><span className="text-xs text-slate-400">{formatDate(post.updatedAt)}</span></div></div>{!trashView && <Link href={`/admin/posts/${post.id}`} className="p-2 text-violet-600" aria-label={`编辑 ${post.title}`}><Edit3 className="h-4 w-4" /></Link>}</div>
            <div className="mt-3 flex flex-wrap gap-2 pl-7">{trashView ? <><Button size="sm" variant="secondary" onClick={() => setAction({ type: "restore", ids: [post.id] })}><ArchiveRestore className="h-3.5 w-3.5" />恢复</Button>{isAdmin && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => { setPermanentPost(post); setConfirmTitle(""); }}>彻底删除</Button>}</> : <><Button size="sm" variant="secondary" onClick={() => void duplicate(post)}><Copy className="h-3.5 w-3.5" />复制</Button><a href={`/api/v1/posts/${post.id}/export`} download className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"><Download className="h-3.5 w-3.5" />导出 MD</a>{isAdmin && <Button size="sm" variant="secondary" onClick={() => void togglePin(post)}>{post.pinned ? "取消置顶" : "置顶"}</Button>}<Button size="sm" variant="ghost" className="text-rose-600" onClick={() => setAction({ type: "delete", ids: [post.id] })}>移入回收站</Button></>}</div>
          </article>)}</div>
          <PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} />
        </>}
      </Card>

      <ConfirmDialog
        open={!!action}
        onClose={() => setAction(null)}
        onConfirm={() => void runAction()}
        loading={processing}
        danger={action?.type === "delete"}
        title={action ? `确认${actionLabels[action.type]}文章` : "确认操作"}
        description={action ? action.type === "delete" ? `将把选中的 ${action.ids.length} 篇文章移入回收站，之后可恢复为草稿。` : action.type === "restore" ? `将把选中的 ${action.ids.length} 篇文章恢复为草稿，清除定时发布和定时下线设置。` : `将对选中的 ${action.ids.length} 篇文章执行“${actionLabels[action.type]}”。系统会逐项校验权限和状态，并列出失败原因。` : ""}
        confirmText={action ? `确认${actionLabels[action.type]}` : "确认执行"}
      />
      <MarkdownImportModal open={importOpen} onClose={() => setImportOpen(false)} onImported={load} />
      <ExternalImportModal open={externalImportOpen} onClose={() => setExternalImportOpen(false)} onImported={load} />

      <Modal open={!!operationResult} onClose={() => setOperationResult(null)} title="批量操作结果" description={operationResult?.message} size="lg">
        <div className="space-y-3 p-5">
          <div className="max-h-80 space-y-2 overflow-y-auto">{operationResult?.results.filter((item) => !item.ok).map((item) => <div key={item.id} className="rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-sm"><p className="font-medium text-slate-700">{postTitle(item.id)}</p><p className="mt-1 text-xs text-rose-600">{item.message}</p><p className="mt-1 text-[11px] text-slate-400">{item.retryable ? "可重试" : "需先调整权限或内容状态"}</p></div>)}</div>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setOperationResult(null)}>关闭</Button>{operationResult && retryableIds.length > 0 && <Button onClick={() => { setAction({ type: operationResult.action, ids: retryableIds }); setOperationResult(null); }}>重试可重试项（{retryableIds.length}）</Button>}</div>
        </div>
      </Modal>

      <Modal open={!!permanentPost} onClose={() => { if (!processing) setPermanentPost(null); }} title="彻底删除文章" description="文章、版本及关联数据将被永久删除，无法通过回收站恢复。" size="md">
        <div className="space-y-4 p-5">
          <p className="text-sm leading-6 text-slate-600">请输入完整文章标题 <strong className="text-slate-900">{permanentPost?.title}</strong> 以确认操作。仅 admin 可执行，操作会写入审计日志。</p>
          <Input value={confirmTitle} onChange={(event) => setConfirmTitle(event.target.value)} placeholder="输入完整文章标题" aria-label="彻底删除确认标题" autoFocus />
          <div className="flex justify-end gap-2"><Button variant="secondary" disabled={processing} onClick={() => setPermanentPost(null)}>取消</Button><Button variant="danger" loading={processing} disabled={confirmTitle !== permanentPost?.title} onClick={() => void removePermanently()}>彻底删除</Button></div>
        </div>
      </Modal>
    </>
  );
}
