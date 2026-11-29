"use client";

import { AlertOctagon, AlertTriangle, ArchiveX, Brush, DatabaseZap, Eraser, History, RotateCcw, SearchCheck, ShieldAlert, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { api } from "./api";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, useToast } from "./ui";
import { errorMessage, formatDate } from "./utils";

type DangerAction = "clearCache" | "rebuildSearchIndex" | "resetSettings" | "cleanLogs" | "emptyTrash" | "restoreDefaults";
interface Operation {
  action: DangerAction;
  title: string;
  summary: string;
  details: string[];
  warning: string;
  icon: LucideIcon;
}
interface OperationResult { action: DangerAction; affected: number; counts: Record<string, number>; taskId: string; completedAt: string }

const operations: Operation[] = [
  {
    action: "clearCache", title: "清理应用缓存", icon: Brush,
    summary: "使设置缓存和 Next.js 路由缓存失效，让后续请求重新读取数据。",
    details: ["清除当前进程中的公开设置缓存。", "使应用布局下的路由缓存失效。", "不删除文章、设置或其他数据库记录。"],
    warning: "缓存重建期间，下一批请求可能出现短暂的数据库查询峰值。",
  },
  {
    action: "rebuildSearchIndex", title: "重建搜索索引", icon: SearchCheck,
    summary: "刷新搜索路由缓存，并重新统计当前可搜索的已发布文章。",
    details: ["当前搜索直接查询数据库，没有独立的搜索索引表。", "按发布状态、发布时间和回收站状态重新统计可搜索文章。", "刷新搜索 API 与搜索页面缓存，并记录本次统计结果。"],
    warning: "不会修改文章内容，但会使现有搜索缓存失效。",
  },
  {
    action: "resetSettings", title: "重置内置设置", icon: RotateCcw,
    summary: "将 defaultSettings 中的设置恢复为默认值，保留自定义设置项。",
    details: ["直接导入代码中的 defaultSettings 默认值到数据库，不修改任何源码文件。", "保留数据库中不属于 defaultSettings 的自定义设置项。", "完成后自动清理设置和路由缓存。"],
    warning: "站点名称、评论策略、OAuth 客户端密钥、Webhook 等内置配置都会恢复默认值，外部服务接入可能立即失效。",
  },
  {
    action: "cleanLogs", title: "按时间清理审计日志", icon: History,
    summary: "永久删除指定开始与结束时间之间的审计日志，结束时间包含在范围内。",
    details: ["开始和结束时间均为必填项，避免误清空全部历史。", "仅删除 AuditLog 记录，不删除访问统计、任务状态或业务数据。", "本次清理操作会在删除后写入一条新的审计记录。"],
    warning: "范围内日志不可恢复。请先使用审计日志 CSV 导出保存需要留档的记录。",
  },
  {
    action: "emptyTrash", title: "清空全部回收站", icon: ArchiveX,
    summary: "永久删除已软删除的文章、评论、媒体、音乐和用户，并逐项返回数量。",
    details: ["只处理 deletedAt 非空的五类记录。", "删除文章时，其关联评论会级联删除，评论影响数包含这部分级联记录。", "五类删除在同一事务中执行；若用户仍被内容引用等约束阻止，整个操作失败并回滚。"],
    warning: "这是永久删除，不会先创建备份。媒体对象存储中的二进制文件不属于本操作的数据库计数范围。",
  },
  {
    action: "restoreDefaults", title: "恢复系统默认配置", icon: DatabaseZap,
    summary: "恢复全部内置设置、删除非内置自定义设置，并清理应用缓存。",
    details: ["导入全部 defaultSettings 默认值，不修改设置源码。", "删除数据库中不在 defaultSettings 内的自定义设置项。", "清理设置与路由缓存；不会删除文章、评论、媒体、音乐或用户。"],
    warning: "影响范围大于“重置内置设置”。自定义设置以及已配置的外部服务参数都会被移除或重置。",
  },
];

const countLabels: Record<string, string> = {
  posts: "文章", comments: "评论", media: "媒体", music: "音乐", users: "用户", auditLogs: "审计日志",
  settings: "内置设置", customSettingsRemoved: "删除自定义设置", indexedPosts: "可搜索文章", refreshedRoutes: "刷新路由",
  settingsCache: "设置缓存", routeCache: "路由缓存",
};

export function DangerManager() {
  const [pending, setPending] = useState<Operation | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [running, setRunning] = useState<DangerAction | null>(null);
  const [results, setResults] = useState<Partial<Record<DangerAction, OperationResult>>>({});
  const [range, setRange] = useState({ start: "", end: "" });
  const { toast } = useToast();

  function openConfirmation(operation: Operation) {
    setConfirmText("");
    setPending(operation);
  }

  async function execute() {
    if (!pending || confirmText !== "DANGER") return;
    let start: string | undefined;
    let end: string | undefined;
    if (pending.action === "cleanLogs") {
      if (!range.start || !range.end) { toast("请选择日志清理的开始和结束时间", "error"); return; }
      const from = new Date(range.start);
      const to = new Date(range.end);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) { toast("日志时间范围无效，请检查开始和结束时间", "error"); return; }
      start = from.toISOString();
      end = to.toISOString();
    }
    setRunning(pending.action);
    try {
      const response = await api<OperationResult>("/danger", { method: "POST", body: JSON.stringify({ action: pending.action, confirmText, start, end }) });
      setResults((current) => ({ ...current, [pending.action]: response.data }));
      toast(`${pending.title}完成，影响 ${response.data.affected} 项`);
      setPending(null);
      setConfirmText("");
    } catch (reason) {
      toast(`${pending.title}失败：${errorMessage(reason)}`, "error");
    } finally {
      setRunning(null);
    }
  }

  return <>
    <PageHeader title="危险操作" description="集中执行缓存、索引、配置、日志和回收站维护。所有操作均要求管理员权限与显式二次确认。" />
    <div className="mb-6 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm leading-6 text-rose-800"><ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" /><div><h2 className="font-semibold">执行前请先备份并核对影响范围</h2><p className="mt-1">每项操作都会检查同源请求与 admin 权限，要求输入 DANGER，写入 TaskRun 任务状态、成功或失败审计，并返回逐项影响数。按钮不可用并不代表接口可绕过校验。</p></div></div>
    <div className="grid gap-5 xl:grid-cols-2">
      {operations.map((operation) => {
        const Icon = operation.icon;
        const result = results[operation.action];
        return <Card key={operation.action} className="flex flex-col p-5">
          <div className="flex items-start gap-3"><span className="rounded-xl bg-rose-50 p-2.5 text-rose-600"><Icon className="h-5 w-5" /></span><div><h2 className="font-semibold text-slate-800">{operation.title}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{operation.summary}</p></div></div>
          <ul className="mt-4 flex-1 space-y-2 text-xs leading-5 text-slate-500">{operation.details.map((detail) => <li key={detail} className="flex gap-2"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-300" />{detail}</li>)}</ul>
          <p className="mt-4 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-700"><AlertTriangle className="h-4 w-4 shrink-0" />{operation.warning}</p>
          {operation.action === "cleanLogs" && <div className="mt-4 grid gap-3 sm:grid-cols-2"><Field label="开始时间" required><Input type="datetime-local" value={range.start} onChange={(event) => setRange((current) => ({ ...current, start: event.target.value }))} /></Field><Field label="结束时间（包含）" required><Input type="datetime-local" value={range.end} onChange={(event) => setRange((current) => ({ ...current, end: event.target.value }))} /></Field></div>}
          {result && <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><Badge tone="green">已完成 · 影响 {result.affected} 项</Badge><span className="text-[10px] text-emerald-700">{formatDate(result.completedAt)}</span></div><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-emerald-800">{Object.entries(result.counts).map(([key, value]) => <span key={key}>{countLabels[key] || key}：<strong>{value}</strong></span>)}</div><p className="mt-2 font-mono text-[10px] text-emerald-600">TaskRun: {result.taskId}</p></div>}
          <Button className="mt-5 w-full" variant="danger" loading={running === operation.action} disabled={running !== null} onClick={() => openConfirmation(operation)}><Eraser className="h-4 w-4" />执行{operation.title}</Button>
        </Card>;
      })}
    </div>

    <Modal open={!!pending} onClose={() => { if (!running) setPending(null); }} title={pending ? `二次确认：${pending.title}` : "二次确认"} description="此确认不会跳过服务端权限、参数和审计校验" size="md">
      {pending && <div className="p-6">
        <div className="flex gap-3 rounded-xl bg-rose-50 p-4"><AlertOctagon className="h-6 w-6 shrink-0 text-rose-600" /><div><h3 className="text-sm font-semibold text-rose-800">请再次阅读实际影响</h3><p className="mt-1 text-sm leading-6 text-rose-700">{pending.warning}</p></div></div>
        <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-600">{pending.details.map((detail) => <li key={detail} className="flex gap-2"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-300" />{detail}</li>)}</ul>
        {pending.action === "cleanLogs" && <p className="mt-4 rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-600">{range.start || "未选择开始时间"} → {range.end || "未选择结束时间"}</p>}
        <Field label="请输入 DANGER 确认执行" className="mt-5" hint="必须完全大写" required><Input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} placeholder="DANGER" autoComplete="off" disabled={running !== null} /></Field>
        <div className="mt-6 flex justify-end gap-2"><Button variant="secondary" disabled={running !== null} onClick={() => setPending(null)}>取消</Button><Button variant="danger" loading={running === pending.action} disabled={confirmText !== "DANGER" || (pending.action === "cleanLogs" && (!range.start || !range.end))} onClick={() => void execute()}>{running ? "正在执行并记录任务" : "我已了解后果，确认执行"}</Button></div>
      </div>}
    </Modal>
  </>;
}
