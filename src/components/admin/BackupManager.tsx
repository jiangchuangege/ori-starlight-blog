"use client";

import { AlertTriangle, CheckCircle2, DatabaseBackup, Download, Eye, FileJson, HardDriveDownload, RefreshCw, Upload, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "./api";
import { Badge, Button, Card, Field, Input, Modal, PageHeader, Select, useToast } from "./ui";
import { downloadBlob, errorMessage, formatBytes } from "./utils";

const MODULES = [
  { id: "posts", label: "文章", description: "文章、版本、标签关联与点赞" },
  { id: "tags", label: "标签", description: "标签资料与统计字段" },
  { id: "categories", label: "分类", description: "分类及层级关系" },
  { id: "comments", label: "评论", description: "评论及回复关系" },
  { id: "music", label: "音乐", description: "音乐索引与歌词" },
  { id: "settings", label: "设置", description: "站点设置项" },
  { id: "users", label: "用户", description: "用户资料，不包含密码哈希" },
  { id: "friendLinks", label: "友情链接", description: "友链与审核状态" },
  { id: "messages", label: "留言", description: "留言及回复关系" },
] as const;
type ModuleId = typeof MODULES[number]["id"];
type ModuleStatus = "idle" | "queued" | "running" | "completed" | "failed";
interface ModuleState { status: ModuleStatus; error?: string; records?: number }
interface ImportFile { name: string; size: number; data: unknown }
interface BackupResponse { meta: { filename?: string; modules?: ModuleId[]; taskId?: string }; [key: string]: unknown }
interface ImportSummary { total: number; created: number; updated: number; skipped: number; conflicts: number }
interface ImportPreview {
  previewToken: string;
  taskId: string;
  summary: ImportSummary;
  modules: Array<ImportSummary & { module: string }>;
  items: Array<{ module: string; table: string; id: string; action: "create" | "update" | "skip"; conflicts: string[] }>;
  itemsTruncated: boolean;
}
interface ImportResult { affected: number; passwordResetRequired: number; summary: ImportSummary; taskId: string }

const initialModuleStates = () => Object.fromEntries(MODULES.map((module) => [module.id, { status: "idle" }])) as Record<ModuleId, ModuleState>;
const moduleLabel = (id: string) => MODULES.find((module) => module.id === id)?.label || id;
const actionLabel = { create: "新增", update: "更新", skip: "跳过" } as const;

export function BackupManager() {
  const inputRef = useRef<HTMLInputElement>(null);
  const partsRef = useRef<Partial<Record<ModuleId, Record<string, unknown>>>>({});
  const filenamesRef = useRef<Partial<Record<ModuleId, string>>>({});
  const [selected, setSelected] = useState<ModuleId[]>(MODULES.map((module) => module.id));
  const [moduleStates, setModuleStates] = useState<Record<ModuleId, ModuleState>>(initialModuleStates);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [file, setFile] = useState<ImportFile | null>(null);
  const [conflict, setConflict] = useState<"skip" | "overwrite">("skip");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [fileError, setFileError] = useState("");
  const { toast } = useToast();

  function updateModule(module: ModuleId, state: ModuleState) {
    setModuleStates((current) => ({ ...current, [module]: state }));
  }

  function toggleModule(module: ModuleId) {
    if (exporting) return;
    setSelected((current) => current.includes(module) ? current.filter((item) => item !== module) : MODULES.map((item) => item.id).filter((item) => item === module || current.includes(item)));
    partsRef.current = {};
    filenamesRef.current = {};
    setModuleStates(initialModuleStates());
    setProgress({ done: 0, total: 0 });
  }

  async function exportSelected(retryFailed = false) {
    const targets = retryFailed ? selected.filter((module) => moduleStates[module].status === "failed") : selected;
    if (!targets.length) { toast(retryFailed ? "没有需要重试的模块" : "请至少选择一个备份模块", "info"); return; }
    setExporting(true);
    if (!retryFailed) {
      partsRef.current = {};
      filenamesRef.current = {};
      setModuleStates(Object.fromEntries(MODULES.map((module) => [module.id, { status: selected.includes(module.id) ? "queued" : "idle" }])) as Record<ModuleId, ModuleState>);
    }
    setProgress({ done: 0, total: targets.length });
    let done = 0;
    for (const moduleId of targets) {
      updateModule(moduleId, { status: "running" });
      try {
        const response = await api<BackupResponse>(`/backup?format=json&modules=${encodeURIComponent(moduleId)}`);
        const { meta, ...tables } = response.data;
        const records = Object.values(tables).reduce<number>((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
        partsRef.current[moduleId] = tables;
        if (meta.filename) filenamesRef.current[moduleId] = meta.filename;
        updateModule(moduleId, { status: "completed", records });
      } catch (reason) {
        delete partsRef.current[moduleId];
        updateModule(moduleId, { status: "failed", error: errorMessage(reason) });
      } finally {
        done += 1;
        setProgress({ done, total: targets.length });
      }
    }
    const missing = selected.filter((module) => !partsRef.current[module]);
    if (missing.length) {
      toast(`${missing.map(moduleLabel).join("、")} 导出失败，可仅重试失败模块`, "error");
      setExporting(false);
      return;
    }
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = filenamesRef.current[selected[0]] || `ori-starlight-backup-selected-${timestamp}.json`;
      const snapshot = {
        meta: { format: "ori-starlight-backup", version: 1, schemaVersion: 1, createdAt: new Date().toISOString(), modules: selected, filename },
        ...Object.assign({}, ...selected.map((module) => partsRef.current[module])),
      };
      downloadBlob(new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json;charset=utf-8" }), filename);
      setLastExport(new Date().toLocaleString("zh-CN"));
      toast(`已导出 ${selected.length} 个模块，文件下载已开始`);
    } catch (reason) {
      toast(`备份文件生成失败：${errorMessage(reason)}`, "error");
    } finally {
      setExporting(false);
    }
  }

  async function chooseFile(selectedFile?: File) {
    setFileError("");
    setFile(null);
    setPreview(null);
    if (!selectedFile) return;
    if (!selectedFile.name.toLowerCase().endsWith(".json") && selectedFile.type !== "application/json") { setFileError("请选择 JSON 格式的备份文件"); return; }
    if (selectedFile.size > 20 * 1024 * 1024) { setFileError("备份文件不能超过 20MB"); return; }
    try {
      const text = await selectedFile.text();
      const data = JSON.parse(text) as unknown;
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("备份根节点必须是对象");
      setFile({ name: selectedFile.name, size: selectedFile.size, data });
    } catch (reason) {
      setFileError(`无法读取备份：${errorMessage(reason)}`);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function previewImport() {
    if (!file) return;
    setPreviewing(true);
    setPreview(null);
    try {
      const response = await api<ImportPreview>("/backup", { method: "POST", body: JSON.stringify({ data: file.data, dryRun: true, conflict, fileName: file.name }) });
      setPreview(response.data);
      toast("预览完成，本次 dryRun 未修改任何数据");
    } catch (reason) {
      toast(errorMessage(reason), "error");
    } finally {
      setPreviewing(false);
    }
  }

  async function importBackup() {
    if (!file || !preview || confirmText !== "RESTORE") return;
    setImporting(true);
    try {
      const response = await api<ImportResult>("/backup", {
        method: "POST",
        body: JSON.stringify({ data: file.data, dryRun: false, conflict, previewToken: preview.previewToken, confirmText, fileName: file.name }),
      });
      toast(`导入完成，实际写入 ${response.data.affected} 条记录${response.data.passwordResetRequired ? `；${response.data.passwordResetRequired} 个新用户需重置密码` : ""}`);
      setConfirmOpen(false);
      setConfirmText("");
      setFile(null);
      setPreview(null);
    } catch (reason) {
      toast(`${errorMessage(reason)}。事务已回滚，请检查备份或重新预览`, "error");
    } finally {
      setImporting(false);
    }
  }

  const failedModules = selected.filter((module) => moduleStates[module].status === "failed");
  const fileSummary = file && file.data && typeof file.data === "object" && !Array.isArray(file.data)
    ? Object.entries(file.data as Record<string, unknown>).filter(([, value]) => Array.isArray(value)).map(([key, value]) => `${key}: ${(value as unknown[]).length} 条`)
    : [];

  return <>
    <PageHeader title="数据备份" description="按模块导出 JSON，预览新增、更新与冲突后，再通过二次确认事务导入。" />
    <div className="grid gap-6 xl:grid-cols-2">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-violet-600 to-indigo-700 p-6 text-white">
          <span className="inline-flex rounded-2xl bg-white/15 p-3"><DatabaseBackup className="h-7 w-7" /></span>
          <h2 className="mt-5 text-xl font-semibold">选择性导出</h2>
          <p className="mt-2 text-sm leading-6 text-violet-100">每个模块独立请求并记录任务与审计；失败后可仅重试失败项，已成功模块不会重复下载。</p>
        </div>
        <div className="p-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-700">备份模块（{selected.length}/{MODULES.length}）</span>
            <div className="flex gap-2"><Button size="sm" variant="ghost" disabled={exporting} onClick={() => { setSelected(MODULES.map((module) => module.id)); partsRef.current = {}; setModuleStates(initialModuleStates()); }}>全选</Button><Button size="sm" variant="ghost" disabled={exporting} onClick={() => { setSelected([]); partsRef.current = {}; setModuleStates(initialModuleStates()); }}>清空</Button></div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {MODULES.map((module) => {
              const state = moduleStates[module.id];
              return <label key={module.id} className={`rounded-xl border p-3 text-sm transition ${selected.includes(module.id) ? "border-violet-200 bg-violet-50/60" : "border-slate-200 bg-white"}`}>
                <span className="flex items-start gap-2.5">
                  <input type="checkbox" className="mt-1 h-4 w-4 accent-violet-600" checked={selected.includes(module.id)} disabled={exporting} onChange={() => toggleModule(module.id)} />
                  <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2 font-medium text-slate-700">{module.label}{state.status === "completed" && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}{state.status === "failed" && <XCircle className="h-4 w-4 text-rose-500" />}</span><span className="mt-0.5 block text-xs leading-5 text-slate-400">{module.description}</span>{state.records !== undefined && <span className="mt-1 block text-xs text-emerald-600">已导出 {state.records} 条</span>}{state.error && <span className="mt-1 block break-words text-xs text-rose-600">{state.error}</span>}</span>
                </span>
              </label>;
            })}
          </div>
          {(exporting || progress.done > 0) && <div className="mt-5"><div className="mb-1.5 flex justify-between text-xs text-slate-500"><span>{exporting ? "正在逐模块导出" : "本轮处理进度"}</span><span>{progress.done}/{progress.total}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${progress.total ? Math.round(progress.done / progress.total * 100) : 0}%` }} /></div></div>}
          <p className="mt-4 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-700"><AlertTriangle className="h-4 w-4 shrink-0" />用户密码哈希永不导出。文章依赖作者与分类，迁移到空站点时请同时选择用户和分类；二进制媒体文件仍需另行备份。</p>
          <Button className="mt-5 w-full" loading={exporting} disabled={!selected.length} onClick={() => void exportSelected()}><Download className="h-4 w-4" />{exporting ? "正在生成备份…" : "导出所选模块"}</Button>
          {failedModules.length > 0 && <Button className="mt-2 w-full" variant="secondary" disabled={exporting} onClick={() => void exportSelected(true)}><RefreshCw className="h-4 w-4" />重试失败模块（{failedModules.length}）</Button>}
          {lastExport && <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-xs text-emerald-700">本次会话最近导出：{lastExport}</p>}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="bg-slate-900 p-6 text-white"><span className="inline-flex rounded-2xl bg-white/10 p-3"><HardDriveDownload className="h-7 w-7" /></span><h2 className="mt-5 text-xl font-semibold">预览与恢复</h2><p className="mt-2 text-sm leading-6 text-slate-300">先校验 contentType、大小、schemaVersion 与模块结构，再执行 dryRun；正式导入必须提供有效预览凭证。</p></div>
        <div className="p-6">
          <input ref={inputRef} type="file" accept="application/json,.json" className="sr-only" onChange={(event) => void chooseFile(event.target.files?.[0])} />
          <button onClick={() => inputRef.current?.click()} className="flex w-full flex-col items-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-7 text-slate-400 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-500"><Upload className="mb-2 h-7 w-7" /><span className="text-sm font-medium">选择 JSON 备份文件</span><span className="mt-1 text-xs">最大 20MB，正式请求上限 25MB</span></button>
          {fileError && <p className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-600" role="alert">{fileError}</p>}
          {file && <div className="mt-4 rounded-xl border border-violet-100 bg-violet-50/50 p-4"><div className="flex items-center gap-3"><FileJson className="h-6 w-6 text-violet-500" /><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-700">{file.name}</p><p className="text-xs text-slate-400">{formatBytes(file.size)} · 本地 JSON 解析成功</p></div></div>{fileSummary.length > 0 && <div className="mt-3 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">{fileSummary.map((item) => <span key={item} className="rounded bg-white px-2 py-1 text-[10px] text-slate-500">{item}</span>)}</div>}</div>}
          <Field label="唯一冲突策略" className="mt-5"><Select value={conflict} onChange={(event) => { setConflict(event.target.value as "skip" | "overwrite"); setPreview(null); }}><option value="skip">跳过冲突（保留现有记录，关联会指向现有记录）</option><option value="overwrite">覆盖冲突（更新同 ID 或唯一字段匹配的记录）</option></Select></Field>
          <div className="mt-4 flex gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-700"><AlertTriangle className="h-4 w-4 shrink-0" /><span>覆盖可能改变现有内容。正式导入在单个事务中执行，任一记录失败会全部回滚并写入失败审计。</span></div>
          <Button className="mt-5 w-full" variant="secondary" loading={previewing} disabled={!file || importing} onClick={() => void previewImport()}><Eye className="h-4 w-4" />{preview ? "重新执行 dryRun 预览" : "校验并预览导入"}</Button>
          {preview && <div className="mt-5 rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-slate-800">导入预览</h3><Badge tone="green">未修改数据</Badge></div>
            <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">{([["新增", preview.summary.created, "text-emerald-600"], ["更新", preview.summary.updated, "text-violet-600"], ["跳过", preview.summary.skipped, "text-slate-500"], ["冲突", preview.summary.conflicts, "text-amber-600"]] as const).map(([label, value, color]) => <div key={label} className="rounded-lg bg-slate-50 p-2"><strong className={`block text-lg ${color}`}>{value}</strong><span className="text-slate-400">{label}</span></div>)}</div>
            <div className="mt-3 max-h-44 overflow-y-auto rounded-lg border border-slate-100"><table className="w-full text-left text-xs"><thead className="bg-slate-50 text-slate-400"><tr><th className="px-3 py-2">模块</th><th className="px-2 py-2">新增</th><th className="px-2 py-2">更新</th><th className="px-2 py-2">跳过</th><th className="px-2 py-2">冲突</th></tr></thead><tbody className="divide-y divide-slate-100">{preview.modules.map((item) => <tr key={item.module}><td className="px-3 py-2 text-slate-600">{moduleLabel(item.module)}</td><td className="px-2 py-2">{item.created}</td><td className="px-2 py-2">{item.updated}</td><td className="px-2 py-2">{item.skipped}</td><td className="px-2 py-2">{item.conflicts}</td></tr>)}</tbody></table></div>
            <details className="mt-3 text-xs"><summary className="cursor-pointer text-slate-500">查看逐条计划（最多 500 条）</summary><div className="mt-2 max-h-40 space-y-1 overflow-y-auto">{preview.items.map((item, index) => <div key={`${item.table}-${item.id}-${index}`} className="flex items-center gap-2 rounded bg-slate-50 px-2 py-1.5"><Badge tone={item.action === "create" ? "green" : item.action === "update" ? "violet" : "slate"}>{actionLabel[item.action]}</Badge><span className="truncate font-mono text-slate-500">{item.table}/{item.id}</span>{item.conflicts.length > 0 && <span className="ml-auto text-amber-600">{item.conflicts.join(",")}</span>}</div>)}</div></details>
            <Button className="mt-4 w-full" variant="danger" onClick={() => { setConfirmText(""); setConfirmOpen(true); }}><Upload className="h-4 w-4" />二次确认并导入</Button>
          </div>}
        </div>
      </Card>
    </div>

    <Card className="mt-6 p-5"><h2 className="text-sm font-semibold text-slate-800">恢复边界</h2><div className="mt-3 grid gap-4 text-xs leading-5 text-slate-500 sm:grid-cols-3"><p><strong className="mb-1 block text-slate-700">预览有效期</strong>预览凭证与当前管理员、备份内容和冲突策略绑定，15 分钟后失效。</p><p><strong className="mb-1 block text-slate-700">用户密码</strong>新备份不含密码哈希；没有可用哈希的新用户使用随机不可知密码。旧版合法 bcrypt 哈希仅为兼容恢复而识别，请仅导入可信文件。</p><p><strong className="mb-1 block text-slate-700">旧版兼容</strong>无 modules 的完整导出及旧版 merge/overwrite API 仍可使用；新流程不会清空备份之外的记录。</p></div></Card>

    <Modal open={confirmOpen} onClose={() => { if (!importing) setConfirmOpen(false); }} title="确认事务导入" description={`${file?.name || "备份"} · ${conflict === "skip" ? "跳过冲突" : "覆盖冲突"}`} size="sm">
      <div className="p-6"><div className="flex gap-3 rounded-xl bg-rose-50 p-4 text-sm leading-6 text-rose-700"><AlertTriangle className="mt-1 h-5 w-5 shrink-0" /><p>即将新增 {preview?.summary.created || 0} 条、更新 {preview?.summary.updated || 0} 条、跳过 {preview?.summary.skipped || 0} 条。请确认已保存当前数据；导入成功后无法自动撤销。</p></div><Field label="请输入 RESTORE 完成二次确认" className="mt-5" required><Input value={confirmText} onChange={(event) => setConfirmText(event.target.value)} autoComplete="off" placeholder="RESTORE" disabled={importing} /></Field><div className="mt-6 flex justify-end gap-2"><Button variant="secondary" disabled={importing} onClick={() => setConfirmOpen(false)}>取消</Button><Button variant="danger" loading={importing} disabled={confirmText !== "RESTORE"} onClick={() => void importBackup()}>{importing ? "正在事务导入" : "确认导入"}</Button></div></div>
    </Modal>
  </>;
}
