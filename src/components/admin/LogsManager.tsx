"use client";

import { Download, Eye, FileJson, History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, normalizeList, Pagination, queryString } from "./api";
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, useToast } from "./ui";
import { downloadBlob, errorMessage, formatDate } from "./utils";

interface LogRow { id: string; userId?: string; action: string; targetType: string; targetId?: string; detail: string; ip?: string; userAgent?: string; createdAt: string; user?: { username: string; email?: string } }

export function LogsManager() {
  const [items, setItems] = useState<LogRow[]>([]); const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1); const [searchInput, setSearchInput] = useState(""); const [search, setSearch] = useState("");
  const [action, setAction] = useState(""); const [targetType, setTargetType] = useState(""); const [startDate, setStartDate] = useState(""); const [endDate, setEndDate] = useState("");
  const [loading, setLoading] = useState(true); const [exporting, setExporting] = useState(false); const [error, setError] = useState(""); const [detail, setDetail] = useState<LogRow | null>(null);
  const { toast } = useToast();
  const filters = useCallback(() => ({ search, action, targetType, startDate, endDate }), [search, action, targetType, startDate, endDate]);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await api<unknown>(`/logs${queryString({ ...filters(), page, pageSize: 20 })}`); const list = normalizeList<LogRow>(response.data); setItems(list); if (response.pagination) setPagination(response.pagination); else setPagination({ page, pageSize: 20, total: list.length, totalPages: 1 }); }
    catch (reason) { setError(errorMessage(reason)); } finally { setLoading(false); }
  }, [page, filters]);
  useEffect(() => { void load(); }, [load]);
  function reset() { setSearch(""); setSearchInput(""); setAction(""); setTargetType(""); setStartDate(""); setEndDate(""); setPage(1); }
  async function exportCsv() {
    setExporting(true);
    try {
      const response = await fetch(`/api/v1/logs/export${queryString({ start: startDate, end: endDate, user: search, action, module: targetType })}`, {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "text/csv" },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        if (response.status === 401) window.dispatchEvent(new CustomEvent("admin:unauthorized"));
        throw new ApiError(payload?.message || `导出失败（${response.status}）`, response.status);
      }
      const count = Number(response.headers.get("X-Export-Count") || 0);
      const truncated = response.headers.get("X-Export-Truncated") === "true";
      if (!count) { toast("当前筛选条件下没有可导出的日志", "info"); return; }
      const disposition = response.headers.get("Content-Disposition") || "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] || `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      downloadBlob(await response.blob(), filename);
      toast(`已导出 ${count} 条脱敏日志${truncated ? "，单次最多 10000 条，请缩小时间范围后继续导出" : ""}`, truncated ? "info" : "success");
    } catch (reason) { toast(errorMessage(reason), "error"); } finally { setExporting(false); }
  }
  function prettyDetail(value: string) { try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value || "{}"; } }

  return <><PageHeader title="审计日志" description="追踪登录、内容变更与系统操作，支持组合筛选和 CSV 导出。" actions={<Button variant="secondary" loading={exporting} onClick={() => void exportCsv()}><Download className="h-4 w-4" />导出 CSV</Button>} /><Card><div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 xl:grid-cols-[1fr_140px_140px_150px_150px_auto]"><SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder="搜索用户、资源 ID 或详情" /><Select value={action} onChange={(event) => { setAction(event.target.value); setPage(1); }} aria-label="筛选操作类型"><option value="">全部操作</option><option value="create">创建</option><option value="update">更新</option><option value="delete">删除</option><option value="login">登录</option><option value="publish">发布</option><option value="backup">备份</option></Select><Select value={targetType} onChange={(event) => { setTargetType(event.target.value); setPage(1); }} aria-label="筛选资源类型"><option value="">全部资源</option><option value="post">文章</option><option value="comment">评论</option><option value="media">媒体</option><option value="music">音乐</option><option value="user">用户</option><option value="setting">设置</option><option value="backup">备份</option></Select><Input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPage(1); }} aria-label="开始日期" /><Input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPage(1); }} aria-label="结束日期" /><div className="flex gap-2"><Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button><Button variant="ghost" onClick={reset}>重置</Button></div></div>{loading ? <LoadingState rows={9} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? <EmptyState title="没有匹配的日志" description="调整日期或筛选条件后再试。" /> : <><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-medium">时间</th><th className="px-4 py-3 font-medium">操作者</th><th className="px-4 py-3 font-medium">操作</th><th className="px-4 py-3 font-medium">目标资源</th><th className="px-4 py-3 font-medium">IP 地址</th><th className="px-5 py-3 text-right font-medium">详情</th></tr></thead><tbody className="divide-y divide-slate-100">{items.map((log) => <tr key={log.id} className="hover:bg-slate-50/70"><td className="whitespace-nowrap px-5 py-4 text-xs text-slate-400">{formatDate(log.createdAt)}</td><td className="px-4 py-4"><div className="flex items-center gap-2"><span className="rounded-lg bg-violet-50 p-1.5 text-violet-500"><History className="h-3.5 w-3.5" /></span><span className="text-sm font-medium text-slate-700">{log.user?.username || "系统"}</span></div></td><td className="px-4 py-4"><Badge tone={log.action.toLowerCase().includes("delete") ? "red" : log.action.toLowerCase().includes("create") ? "green" : "violet"}>{log.action}</Badge></td><td className="max-w-xs px-4 py-4"><p className="text-sm text-slate-600">{log.targetType}</p><p className="mt-0.5 truncate font-mono text-xs text-slate-400">{log.targetId || "—"}</p></td><td className="px-4 py-4 font-mono text-xs text-slate-400">{log.ip || "—"}</td><td className="px-5 py-4 text-right"><Button size="sm" variant="ghost" onClick={() => setDetail(log)}><Eye className="h-3.5 w-3.5" />查看</Button></td></tr>)}</tbody></table></div><PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} /></>}</Card>
    <Modal open={!!detail} onClose={() => setDetail(null)} title="日志详情" description={detail ? `${detail.action} · ${formatDate(detail.createdAt)}` : undefined} size="lg">{detail && <div className="space-y-4 p-5"><div className="grid gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2"><div><span className="text-xs text-slate-400">操作者</span><p className="mt-1 text-slate-700">{detail.user?.username || "系统"}</p></div><div><span className="text-xs text-slate-400">目标</span><p className="mt-1 break-all text-slate-700">{detail.targetType} / {detail.targetId || "—"}</p></div><div><span className="text-xs text-slate-400">IP 地址</span><p className="mt-1 text-slate-700">{detail.ip || "—"}</p></div><div><span className="text-xs text-slate-400">User Agent</span><p className="mt-1 break-all text-xs leading-5 text-slate-600">{detail.userAgent || "—"}</p></div></div><div><h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700"><FileJson className="h-4 w-4 text-violet-500" />操作数据</h3><pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 text-xs leading-6 text-slate-200">{prettyDetail(detail.detail)}</pre></div></div>}</Modal></>;
}
