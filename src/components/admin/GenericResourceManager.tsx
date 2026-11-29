"use client";

import { Check, Edit3, ExternalLink, MailCheck, Plus, Trash2, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { FormEvent, ReactNode, useCallback, useEffect, useState } from "react";
import { api, normalizeList, Pagination, queryString } from "./api";
import { ResourceConfig, ResourceField } from "./resourceConfigs";
import { UploadField } from "./UploadField";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, StatusBadge, Switch, Textarea, useToast } from "./ui";
import { cx, errorMessage, formatDate, slugify } from "./utils";

type ResourceRow = Record<string, unknown> & { id: string };
type FormValues = Record<string, unknown>;

function toLocalDateTime(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value)); if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function defaultsFor(config: ResourceConfig): FormValues {
  return Object.fromEntries(config.fields.map((field) => [field.key, field.type === "datetime" ? toLocalDateTime(field.defaultValue) : field.defaultValue ?? (field.type === "boolean" ? false : field.type === "number" ? 0 : "")]));
}

export function GenericResourceManager({ config }: { config: ResourceConfig }) {
  const params = useSearchParams();
  const [items, setItems] = useState<ResourceRow[]>([]); const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 12, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1); const [searchInput, setSearchInput] = useState(params.get("search") || ""); const [search, setSearch] = useState(params.get("search") || ""); const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false); const [editing, setEditing] = useState<ResourceRow | null>(null); const [form, setForm] = useState<FormValues>(() => defaultsFor(config));
  const [slugTouched, setSlugTouched] = useState(false); const [formError, setFormError] = useState(""); const [saving, setSaving] = useState(false); const [deleting, setDeleting] = useState<ResourceRow | null>(null);
  const [references, setReferences] = useState<ResourceRow[]>([]);
  const { toast } = useToast();
  const endpoint = `/admin/resources/${config.slug}`;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await api<unknown>(`${endpoint}${queryString({ page, pageSize: 12, search, status: config.notification ? undefined : status, read: config.notification ? status : undefined, sort: "latest" })}`); const list = normalizeList<ResourceRow>(response.data); setItems(list); if (response.pagination) setPagination(response.pagination); else setPagination({ page, pageSize: 12, total: list.length, totalPages: 1 }); }
    catch (reason) { setError(errorMessage(reason)); } finally { setLoading(false); }
  }, [endpoint, page, search, status, config.notification]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const reference = config.fields.find((field) => field.type === "reference" && field.reference);
    if (!reference?.reference) { setReferences([]); return; }
    void api<unknown>(`/admin/resources/${reference.reference}?page=1&pageSize=100&sort=sort`).then((response) => setReferences(normalizeList(response.data))).catch((reason) => toast(`关联数据加载失败：${errorMessage(reason)}`, "error"));
  }, [config, toast]);
  const openCreate = useCallback(() => { setEditing(null); setForm(defaultsFor(config)); setSlugTouched(false); setFormError(""); setModalOpen(true); }, [config]);
  useEffect(() => { if (params.get("create") === "1") openCreate(); }, [params, openCreate]);
  function openEdit(item: ResourceRow) {
    setEditing(item); const values = defaultsFor(config);
    config.fields.forEach((field) => { const value = item[field.key]; values[field.key] = field.type === "datetime" ? toLocalDateTime(value) : field.type === "json" && typeof value !== "string" ? JSON.stringify(value ?? []) : value ?? (field.type === "boolean" ? false : field.type === "number" ? 0 : ""); });
    setForm(values); setSlugTouched(true); setFormError(""); setModalOpen(true);
  }
  function update(key: string, value: unknown) { setForm((current) => ({ ...current, [key]: value })); setFormError(""); }
  function updatePrimary(field: ResourceField, value: string) {
    update(field.key, value);
    if (!editing && !slugTouched && (field.key === "name" || field.key === "title") && config.fields.some((entry) => entry.key === "slug")) setForm((current) => ({ ...current, [field.key]: value, slug: slugify(value) }));
  }
  function displayName(item: ResourceRow | null): string { if (!item) return ""; return String(item[config.primaryKey] || item.title || item.name || item.email || item.id); }
  function validate(): FormValues | null {
    const payload: FormValues = {};
    for (const field of config.fields) {
      const raw = form[field.key]; const value = typeof raw === "string" ? raw.trim() : raw;
      if (field.required && (value === "" || value === null || value === undefined)) { setFormError(`请填写${field.label}`); return null; }
      if (field.type === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) { setFormError(`${field.label}格式不正确`); return null; }
      if (field.type === "url" && value) { try { new URL(String(value)); } catch { setFormError(`${field.label}必须是包含 http:// 或 https:// 的有效链接`); return null; } }
      if (field.type === "number") { const number = Number(value || 0); if (!Number.isFinite(number) || (field.min !== undefined && number < field.min) || (field.max !== undefined && number > field.max)) { setFormError(`${field.label}需在 ${field.min ?? "不限"} 到 ${field.max ?? "不限"} 之间`); return null; } payload[field.key] = number; continue; }
      if (field.type === "json" && value) { try { const parsed = JSON.parse(String(value)); if (!Array.isArray(parsed)) throw new Error(); payload[field.key] = JSON.stringify(parsed); } catch { setFormError(`${field.label}必须是有效的 JSON 数组`); return null; } continue; }
      if (field.type === "datetime") { payload[field.key] = value ? new Date(String(value)).toISOString() : null; continue; }
      if (field.type === "boolean") { payload[field.key] = Boolean(value); continue; }
      if (["image", "reference", "url", "email"].includes(field.type) || ["parentId", "userId"].includes(field.key)) { payload[field.key] = value || null; continue; }
      payload[field.key] = value ?? "";
    }
    return payload;
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); const payload = validate(); if (!payload) return;
    if (payload.slug) payload.slug = slugify(String(payload.slug));
    setSaving(true); setFormError("");
    try { await api(endpoint, { method: editing ? "PATCH" : "POST", body: JSON.stringify(editing ? { id: editing.id, ...payload } : payload) }); toast(`${config.itemName}已${editing ? "更新" : "创建"}`); setModalOpen(false); await load(); }
    catch (reason) { setFormError(errorMessage(reason)); } finally { setSaving(false); }
  }
  async function patch(item: ResourceRow, values: FormValues, message: string) {
    try { await api(endpoint, { method: "PATCH", body: JSON.stringify({ id: item.id, ...values }) }); toast(message); await load(); }
    catch (reason) { toast(errorMessage(reason), "error"); }
  }
  async function remove() {
    if (!deleting) return; setSaving(true);
    try { await api(endpoint, { method: "DELETE", body: JSON.stringify({ id: deleting.id }) }); toast(`${config.itemName}已删除`); setDeleting(null); await load(); }
    catch (reason) { toast(errorMessage(reason), "error"); } finally { setSaving(false); }
  }

  function cell(item: ResourceRow, key: string, type?: ResourceField["type"]): ReactNode {
    const value = item[key]; if (value === null || value === undefined || value === "") return <span className="text-slate-300">—</span>;
    if (type === "image") return <img src={String(value)} alt="" className="h-11 w-14 rounded-lg object-cover" loading="lazy" />;
    if (type === "url") return <a href={String(value)} target="_blank" rel="noreferrer" className="flex max-w-44 items-center gap-1 truncate text-xs text-violet-500 hover:underline"><span className="truncate">{String(value)}</span><ExternalLink className="h-3 w-3 shrink-0" /></a>;
    if (type === "datetime") return <span className="whitespace-nowrap text-xs text-slate-400">{formatDate(String(value))}</span>;
    if (type === "json") { try { const values = JSON.parse(String(value)) as unknown[]; return <div className="flex max-w-52 flex-wrap gap-1">{values.slice(0, 3).map((entry, index) => <Badge key={index}>{String(entry)}</Badge>)}{values.length > 3 && <Badge>+{values.length - 3}</Badge>}</div>; } catch { return <span className="text-xs text-slate-400">{String(value)}</span>; } }
    return <span className="block max-w-52 truncate text-sm text-slate-500" title={String(value)}>{String(value)}</span>;
  }
  function statusNode(item: ResourceRow) {
    if (config.notification) return item.readAt ? <Badge tone="green">已读</Badge> : <Badge tone="amber">未读</Badge>;
    if (config.statusField) return <StatusBadge status={item[config.statusField] as string | boolean} />;
    return null;
  }
  function quickActions(item: ResourceRow) {
    return <>
      {config.moderation && item.status !== "approved" && <Button size="icon" variant="ghost" className="text-emerald-600 hover:bg-emerald-50" onClick={() => void patch(item, { status: "approved" }, "审核已通过")} aria-label={`通过 ${displayName(item)}`}><Check className="h-4 w-4" /></Button>}
      {config.moderation && item.status !== "rejected" && <Button size="icon" variant="ghost" className="text-amber-600 hover:bg-amber-50" onClick={() => void patch(item, { status: "rejected" }, "已拒绝")} aria-label={`拒绝 ${displayName(item)}`}><X className="h-4 w-4" /></Button>}
      {config.statusField === "enabled" && <Switch checked={Boolean(item.enabled)} onChange={(value) => void patch(item, { enabled: value }, value ? "已启用" : "已停用")} label={`切换 ${displayName(item)} 启停状态`} />}
      {config.slug === "projects" && <Switch checked={item.status !== "disabled"} onChange={(value) => void patch(item, { status: value ? "active" : "disabled" }, value ? "项目已启用" : "项目已停用")} label={`切换 ${displayName(item)} 状态`} />}
      {config.notification && <Button size="icon" variant="ghost" onClick={() => void patch(item, { readAt: item.readAt ? null : new Date().toISOString() }, item.readAt ? "已标记为未读" : "已标记为已读")} aria-label={item.readAt ? "标记为未读" : "标记为已读"}><MailCheck className="h-4 w-4" /></Button>}
    </>;
  }
  function renderField(field: ResourceField) {
    const value = form[field.key]; const required = field.required;
    if (field.type === "textarea" || field.type === "json") return <Textarea value={String(value ?? "")} onChange={(event) => update(field.key, event.target.value)} rows={field.type === "json" ? 3 : 4} placeholder={field.placeholder} className={field.type === "json" ? "font-mono text-xs" : ""} required={required} />;
    if (field.type === "select") return <Select value={String(value ?? "")} onChange={(event) => update(field.key, event.target.value)} required={required}>{!required && <option value="">未设置</option>}{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select>;
    if (field.type === "reference") return <Select value={String(value ?? "")} onChange={(event) => update(field.key, event.target.value)} required={required}><option value="">不关联</option>{references.map((reference) => <option key={reference.id} value={reference.id}>{String(reference.title || reference.name || reference.id)}</option>)}</Select>;
    if (field.type === "boolean") return <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3"><span className="text-sm text-slate-600">{field.help || "设置当前状态"}</span><Switch checked={Boolean(value)} onChange={(checked) => update(field.key, checked)} label={field.label} /></div>;
    if (field.type === "image") return <div className="space-y-3"><Input value={String(value ?? "")} onChange={(event) => update(field.key, event.target.value)} placeholder={field.placeholder || "图片 URL"} required={required} />{value ? <img src={String(value)} alt={`${field.label}预览`} className="h-28 w-44 rounded-xl border border-slate-200 object-cover" /> : null}<UploadField accept="image/jpeg,image/png,image/webp,image/gif,image/avif" label={`上传${field.label}`} onUploaded={(media) => update(field.key, media.url)} /></div>;
    if (field.type === "color") return <div className="flex gap-2"><input type="color" value={String(value || "#8b5cf6")} onChange={(event) => update(field.key, event.target.value)} className="h-10 w-12 rounded-lg border border-slate-200 bg-white p-1" aria-label={field.label} /><Input value={String(value ?? "")} onChange={(event) => update(field.key, event.target.value)} pattern="#[0-9a-fA-F]{6}" required={required} /></div>;
    const inputType = field.type === "datetime" ? "datetime-local" : field.type === "number" ? "number" : field.type === "url" ? "url" : field.type === "email" ? "email" : "text";
    return <Input type={inputType} value={field.type === "number" ? Number(value ?? 0) : String(value ?? "")} onChange={(event) => { const next = field.type === "number" ? Number(event.target.value) : event.target.value; updatePrimary(field, String(next)); }} placeholder={field.placeholder} required={required} min={field.min} max={field.max} step={field.step} />;
  }
  const statusField = config.fields.find((field) => field.key === config.statusField);

  return <>
    <PageHeader title={config.title} description={config.description} actions={<Button onClick={openCreate}><Plus className="h-4 w-4" />新建{config.itemName}</Button>} />
    <Card><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row"><SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder={`搜索${config.title}…`} className="sm:max-w-sm sm:flex-1" />{(statusField || config.notification) && <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="sm:w-36" aria-label="筛选状态"><option value="">全部状态</option>{config.notification ? <><option value="unread">未读</option><option value="read">已读</option></> : statusField?.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}{config.statusField === "enabled" && <><option value="true">已启用</option><option value="false">已停用</option></>}</Select>}<Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button></div>
      {loading ? <LoadingState rows={7} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? <EmptyState title={`没有找到${config.itemName}`} description={search || status ? "调整关键词或筛选条件后再试。" : `创建第一条${config.itemName}记录，数据会真实保存到服务端。`} action={!search && !status && <Button onClick={openCreate}><Plus className="h-4 w-4" />立即创建</Button>} /> : <>
        <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[900px] text-left"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{config.columns.map((column) => <th key={column.key} className="px-4 py-3 font-medium first:pl-5">{column.label}</th>)}{(config.statusField || config.notification) && <th className="px-4 py-3 font-medium">状态</th>}<th className="px-4 py-3 font-medium">创建时间</th><th className="px-5 py-3 text-right font-medium">操作</th></tr></thead><tbody className="divide-y divide-slate-100">{items.map((item) => <tr key={item.id} className="hover:bg-slate-50/70">{config.columns.map((column) => <td key={column.key} className="px-4 py-4 first:pl-5">{column.key === config.primaryKey ? <span className="block max-w-52 truncate text-sm font-medium text-slate-700">{displayName(item)}</span> : cell(item, column.key, column.type)}</td>)}{(config.statusField || config.notification) && <td className="px-4 py-4">{statusNode(item)}</td>}<td className="whitespace-nowrap px-4 py-4 text-xs text-slate-400">{formatDate(item.createdAt as string, false)}</td><td className="px-5 py-4"><div className="flex items-center justify-end gap-0.5">{quickActions(item)}<Button size="icon" variant="ghost" onClick={() => openEdit(item)} aria-label={`编辑 ${displayName(item)}`}><Edit3 className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="text-rose-500 hover:bg-rose-50" onClick={() => setDeleting(item)} aria-label={`删除 ${displayName(item)}`}><Trash2 className="h-4 w-4" /></Button></div></td></tr>)}</tbody></table></div>
        <div className="divide-y divide-slate-100 md:hidden">{items.map((item) => <article key={item.id} className="p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-medium text-slate-800">{displayName(item)}</h2><p className="mt-1 text-xs text-slate-400">{formatDate(item.createdAt as string)}</p></div>{statusNode(item)}</div><div className="mt-3 grid grid-cols-2 gap-2">{config.columns.filter((column) => column.key !== config.primaryKey).slice(0, 4).map((column) => <div key={column.key} className="min-w-0"><p className="text-[10px] text-slate-400">{column.label}</p><div className="mt-1">{cell(item, column.key, column.type)}</div></div>)}</div><div className="mt-3 flex flex-wrap items-center gap-1">{quickActions(item)}<Button size="sm" variant="ghost" onClick={() => openEdit(item)}><Edit3 className="h-3.5 w-3.5" />编辑</Button><Button size="sm" variant="ghost" className="text-rose-500" onClick={() => setDeleting(item)}><Trash2 className="h-3.5 w-3.5" />删除</Button></div></article>)}</div>
        <PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} />
      </>}
    </Card>
    <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`${editing ? "编辑" : "新建"}${config.itemName}`} description={`字段将保存到 ${config.slug} 资源，带 * 的项目为必填。`} size="lg"><form onSubmit={submit} className="p-5"><div className="grid gap-5 sm:grid-cols-2">{config.fields.map((field) => <Field key={field.key} label={field.label} hint={field.help} required={field.required} className={cx(["textarea", "json", "image", "boolean"].includes(field.type) && "sm:col-span-2")}>{renderField(field)}</Field>)}</div>{formError && <p className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-600" role="alert">{formError}</p>}<div className="mt-6 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>取消</Button><Button type="submit" loading={saving}>{editing ? "保存修改" : `创建${config.itemName}`}</Button></div></form></Modal>
    <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => void remove()} loading={saving} title={`删除${config.itemName}`} description={<>确定删除 <strong>{displayName(deleting)}</strong> 吗？此操作会真实删除服务端记录，且无法撤销。</>} confirmText="确认删除" />
  </>;
}
