"use client";

import { ArchiveRestore, ExternalLink, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Pagination, queryString } from "./api";
import { Button, Card, EmptyState, ErrorState, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, StatusBadge, useToast } from "./ui";
import { errorMessage, formatDate } from "./utils";

type RecycleType = "posts" | "comments" | "media" | "music" | "users";
type Item = { id: string; type: RecycleType; title: string; description: string; status: string; deletedAt: string; expiresAt: string; href?: string; meta?: string };
type Result = { id: string; ok: boolean; message: string; retryable: boolean };
type ListResponse = { items: Item[]; counts: Record<RecycleType, number>; retentionDays: number };
const tabs: Array<{ id: RecycleType; label: string }> = [
  { id: "posts", label: "文章" }, { id: "comments", label: "评论" }, { id: "media", label: "媒体" }, { id: "music", label: "音乐" }, { id: "users", label: "用户" },
];

export function RecycleManager() {
  const [type, setType] = useState<RecycleType>("posts");
  const [data, setData] = useState<ListResponse>({ items: [], counts: { posts: 0, comments: 0, media: 0, music: 0, users: 0 }, retentionDays: 30 });
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [permanentIds, setPermanentIds] = useState<string[]>([]);
  const [confirmation, setConfirmation] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await api<ListResponse>(`/recycle${queryString({ type, page, pageSize: 20, search })}`);
      setData(response.data);
      if (response.pagination) setPagination(response.pagination);
      setSelected(new Set());
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, [type, page, search]);
  useEffect(() => { void load(); }, [load]);

  const ids = useMemo(() => [...selected], [selected]);
  const failedResults = results.filter((item) => !item.ok);
  function toggle(id: string) {
    setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function changeType(next: RecycleType) {
    setType(next); setPage(1); setSearch(""); setSearchInput(""); setResults([]); setPermanentIds([]); setConfirmation("");
  }
  async function run(action: "restore" | "permanent", targetIds: string[]) {
    if (!targetIds.length) return;
    setProcessing(true);
    try {
      const response = await api<{ results: Result[]; succeeded: number; failed: number; message: string }>("/recycle", {
        method: "POST", body: JSON.stringify({ type, action, ids: targetIds, confirmation: action === "permanent" ? confirmation : undefined }),
      });
      setResults(response.data.results);
      toast(response.data.message, response.data.failed ? "info" : "success");
      setPermanentIds([]); setConfirmation("");
      await load();
    } catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setProcessing(false); }
  }

  return <>
    <PageHeader title="回收站" description={`软删除内容保留 ${data.retentionDays} 天。恢复会回到安全状态；彻底删除仅限 admin，必须二次确认并写入审计日志。`} />
    <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="回收站内容类型">
      {tabs.map((tab) => <button key={tab.id} role="tab" aria-selected={type === tab.id} onClick={() => changeType(tab.id)} className={`flex h-10 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium transition ${type === tab.id ? "border-violet-200 bg-violet-50 text-violet-700" : "border-slate-200 bg-white text-slate-500 hover:text-slate-800"}`}>{tab.label}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{data.counts[tab.id]}</span></button>)}
    </div>
    <Card>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
        <SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder={`搜索${tabs.find((tab) => tab.id === type)?.label}…`} className="w-full lg:max-w-md" />
        <Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button>
        {(search || page > 1) && <Button variant="ghost" onClick={() => { setPage(1); setSearch(""); setSearchInput(""); }}><RotateCcw className="h-4 w-4" />重置</Button>}
        {selected.size > 0 && <div className="flex flex-wrap items-center gap-2 lg:ml-auto"><span className="text-xs text-slate-500">已选 {selected.size} 项</span><Button size="sm" variant="secondary" loading={processing} onClick={() => void run("restore", ids)}><ArchiveRestore className="h-4 w-4" />批量恢复</Button><Button size="sm" variant="danger" onClick={() => setPermanentIds(ids)}><Trash2 className="h-4 w-4" />批量彻底删除</Button></div>}
      </div>
      {failedResults.length > 0 && <div className="m-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert"><p className="font-medium">部分操作未完成，其他成功项不会回滚：</p><ul className="mt-2 space-y-1 text-xs">{failedResults.map((result) => <li key={result.id}>{result.id}：{result.message}{result.retryable && "（可重试）"}</li>)}</ul></div>}
      {loading ? <LoadingState /> : error ? <ErrorState message={error} retry={() => void load()} /> : !data.items.length ? <EmptyState title="回收站是空的" description={search ? "没有匹配当前关键词的内容，请重置搜索。" : "被软删除的内容会在这里保留，之后可以恢复或彻底删除。"} /> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="w-12 px-4 py-3"><input type="checkbox" aria-label="选择当前页全部内容" checked={data.items.every((item) => selected.has(item.id))} onChange={() => setSelected(data.items.every((item) => selected.has(item.id)) ? new Set() : new Set(data.items.map((item) => item.id)))} /></th><th className="px-4 py-3 font-medium">内容</th><th className="px-4 py-3 font-medium">原状态</th><th className="px-4 py-3 font-medium">删除时间</th><th className="px-4 py-3 font-medium">保留截止</th><th className="px-4 py-3 text-right font-medium">操作</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.map((item) => <tr key={item.id} className="align-top hover:bg-slate-50/70"><td className="px-4 py-4"><input type="checkbox" aria-label={`选择 ${item.title}`} checked={selected.has(item.id)} onChange={() => toggle(item.id)} /></td><td className="max-w-md px-4 py-4"><div className="flex items-start gap-2"><div className="min-w-0"><p className="break-words font-medium text-slate-800">{item.title}</p><p className="mt-1 line-clamp-2 break-all text-xs leading-5 text-slate-500">{item.description}</p>{item.meta && <p className="mt-1 text-xs text-slate-400">{item.meta}</p>}</div>{item.href && <a href={item.href} target="_blank" rel="noreferrer" className="shrink-0 text-slate-400 hover:text-violet-600" aria-label="打开来源内容"><ExternalLink className="h-4 w-4" /></a>}</div></td><td className="px-4 py-4"><StatusBadge status={item.status} /></td><td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{formatDate(item.deletedAt, true)}</td><td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{formatDate(item.expiresAt)}</td><td className="px-4 py-4"><div className="flex justify-end gap-2"><Button size="sm" variant="secondary" loading={processing} onClick={() => void run("restore", [item.id])}><ArchiveRestore className="h-3.5 w-3.5" />恢复</Button><Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => setPermanentIds([item.id])}><Trash2 className="h-3.5 w-3.5" />彻底删除</Button></div></td></tr>)}</tbody></table></div>}
      <PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} />
    </Card>
    <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />到期时间用于提醒管理员定期清理；系统不会在请求过程中隐式彻底删除。彻底删除用户前必须先转移其文章与媒体归属，避免破坏内容完整性。</p>
    <Modal open={permanentIds.length > 0} onClose={() => { if (!processing) { setPermanentIds([]); setConfirmation(""); } }} title={`彻底删除 ${permanentIds.length} 项内容`} description="此操作无法撤销。文章版本、附件和互动记录等关联数据可能一并删除。" size="sm">
      <div className="space-y-5 p-6"><div><label htmlFor="recycle-confirmation" className="mb-2 block text-sm font-medium text-slate-700">请输入“彻底删除”确认</label><Input id="recycle-confirmation" autoFocus value={confirmation} onChange={(event) => setConfirmation(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && confirmation === "彻底删除") void run("permanent", permanentIds); }} placeholder="彻底删除" autoComplete="off" /></div><div className="flex justify-end gap-2"><Button variant="secondary" disabled={processing} onClick={() => { setPermanentIds([]); setConfirmation(""); }}>取消</Button><Button variant="danger" loading={processing} disabled={confirmation !== "彻底删除"} onClick={() => void run("permanent", permanentIds)}><Trash2 className="h-4 w-4" />确认彻底删除</Button></div></div>
    </Modal>
  </>;
}
