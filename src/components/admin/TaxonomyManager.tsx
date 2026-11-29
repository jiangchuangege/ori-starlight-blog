"use client";

import { Edit3, FolderTree, Plus, Tag, Trash2 } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, normalizeList, Pagination, queryString } from "./api";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, Textarea, useToast } from "./ui";
import { errorMessage, formatDate, slugify } from "./utils";

interface TaxonomyRow { id: string; name: string; slug: string; description: string; sort: number; seoAlias?: string; createdAt: string; count?: number; parentId?: string | null; parent?: TaxonomyRow }
interface TaxonomyForm { name: string; slug: string; description: string; sort: number; seoAlias: string; parentId: string }
const empty: TaxonomyForm = { name: "", slug: "", description: "", sort: 0, seoAlias: "", parentId: "" };

export function TaxonomyManager({ kind }: { kind: "tags" | "categories" }) {
  const category = kind === "categories";
  const [items, setItems] = useState<TaxonomyRow[]>([]);
  const [allCategories, setAllCategories] = useState<TaxonomyRow[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 20, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(""); const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false); const [editing, setEditing] = useState<TaxonomyRow | null>(null);
  const [form, setForm] = useState<TaxonomyForm>(empty); const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState(""); const [saving, setSaving] = useState(false); const [deleting, setDeleting] = useState<TaxonomyRow | null>(null);
  const { toast } = useToast();
  const title = category ? "分类管理" : "标签管理";

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const response = await api<unknown>(`/${kind}${queryString({ page, pageSize: 20, search, sort: "sort" })}`); const list = normalizeList<TaxonomyRow>(response.data); setItems(list); if (response.pagination) setPagination(response.pagination); else setPagination({ page, pageSize: 20, total: list.length, totalPages: 1 }); }
    catch (reason) { setError(errorMessage(reason)); } finally { setLoading(false); }
  }, [kind, page, search]);
  useEffect(() => { void load(); }, [load]);
  const loadAllCategories = useCallback(async () => {
    if (!category) return;
    try { const response = await api<unknown>("/categories?page=1&pageSize=100&sort=sort"); setAllCategories(normalizeList(response.data)); }
    catch { /* 编辑时仍可使用当前页分类 */ }
  }, [category]);
  useEffect(() => { void loadAllCategories(); }, [loadAllCategories]);

  function create() { setEditing(null); setForm({ ...empty, sort: pagination.total }); setSlugTouched(false); setFormError(""); setModalOpen(true); }
  function edit(item: TaxonomyRow) { setEditing(item); setForm({ name: item.name, slug: item.slug, description: item.description || "", sort: item.sort || 0, seoAlias: item.seoAlias || "", parentId: item.parentId || "" }); setSlugTouched(true); setFormError(""); setModalOpen(true); }
  function update<K extends keyof TaxonomyForm>(key: K, value: TaxonomyForm[K]) { setForm((current) => ({ ...current, [key]: value })); setFormError(""); }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) { setFormError("名称不能为空"); return; }
    if (!form.slug.trim()) { setFormError("链接标识不能为空"); return; }
    if (category && form.parentId === editing?.id) { setFormError("分类不能将自身设为父级"); return; }
    setSaving(true); setFormError("");
    try { const payload = { ...form, name: form.name.trim(), slug: slugify(form.slug), parentId: category ? form.parentId || null : undefined, sort: Number(form.sort) }; await api(editing ? `/${kind}/${editing.id}` : `/${kind}`, { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) }); toast(`${category ? "分类" : "标签"}已保存`); setModalOpen(false); await Promise.all([load(), loadAllCategories()]); }
    catch (reason) { setFormError(errorMessage(reason)); } finally { setSaving(false); }
  }
  async function remove() {
    if (!deleting) return; setSaving(true);
    try { await api(`/${kind}/${deleting.id}`, { method: "DELETE" }); toast("删除成功"); setDeleting(null); await Promise.all([load(), loadAllCategories()]); }
    catch (reason) { toast(errorMessage(reason), "error"); } finally { setSaving(false); }
  }

  const parentOptions = allCategories.length ? allCategories : items;
  const invalidParents = useMemo(() => {
    if (!category || !editing) return new Set<string>();
    const invalid = new Set([editing.id]); let changed = true;
    while (changed) { changed = false; parentOptions.forEach((item) => { if (item.parentId && invalid.has(item.parentId) && !invalid.has(item.id)) { invalid.add(item.id); changed = true; } }); }
    return invalid;
  }, [category, editing, parentOptions]);
  const parentName = (item: TaxonomyRow) => item.parent?.name || parentOptions.find((parent) => parent.id === item.parentId)?.name || "顶级分类";

  return (
    <>
      <PageHeader title={title} description={category ? "通过父子层级组织文章，排序值越小越靠前。" : "管理文章主题标签、SEO 别名与展示顺序。"} actions={<Button onClick={create}><Plus className="h-4 w-4" />新建{category ? "分类" : "标签"}</Button>} />
      <Card><div className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row"><SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder={`搜索${category ? "分类" : "标签"}名称或标识`} className="sm:max-w-sm sm:flex-1" /><Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button></div>
        {loading ? <LoadingState rows={7} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? <EmptyState title={`暂无${category ? "分类" : "标签"}`} description={search ? "没有找到匹配结果，请更换关键词。" : `创建第一个${category ? "分类" : "标签"}，更好地组织文章。`} action={!search && <Button onClick={create}><Plus className="h-4 w-4" />立即创建</Button>} /> : <><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-5 py-3 font-medium">名称</th>{category && <th className="px-4 py-3 font-medium">父级</th>}<th className="px-4 py-3 font-medium">链接标识</th><th className="px-4 py-3 font-medium">排序</th>{!category && <th className="px-4 py-3 font-medium">文章数</th>}<th className="px-4 py-3 font-medium">创建时间</th><th className="px-5 py-3 text-right font-medium">操作</th></tr></thead><tbody className="divide-y divide-slate-100">{items.map((item) => <tr key={item.id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><div className="flex items-center gap-3"><span className="rounded-lg bg-violet-50 p-2 text-violet-500">{category ? <FolderTree className="h-4 w-4" /> : <Tag className="h-4 w-4" />}</span><div><p className="text-sm font-medium text-slate-700">{item.name}</p>{item.description && <p className="mt-0.5 max-w-xs truncate text-xs text-slate-400">{item.description}</p>}</div></div></td>{category && <td className="px-4 py-4 text-sm text-slate-500">{item.parentId ? <Badge tone="blue">{parentName(item)}</Badge> : <span>顶级分类</span>}</td>}<td className="px-4 py-4 font-mono text-xs text-slate-500">{item.slug}</td><td className="px-4 py-4 text-sm text-slate-500">{item.sort}</td>{!category && <td className="px-4 py-4"><Badge tone="violet">{item.count || 0}</Badge></td>}<td className="px-4 py-4 text-xs text-slate-400">{formatDate(item.createdAt, false)}</td><td className="px-5 py-4"><div className="flex justify-end gap-1"><Button size="icon" variant="ghost" onClick={() => edit(item)} aria-label={`编辑 ${item.name}`}><Edit3 className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="text-rose-500 hover:bg-rose-50" onClick={() => setDeleting(item)} aria-label={`删除 ${item.name}`}><Trash2 className="h-4 w-4" /></Button></div></td></tr>)}</tbody></table></div><PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} /></>}
      </Card>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`${editing ? "编辑" : "新建"}${category ? "分类" : "标签"}`} size="md"><form onSubmit={submit} className="space-y-4 p-5"><div className="grid gap-4 sm:grid-cols-2"><Field label="名称" required><Input autoFocus value={form.name} onChange={(event) => { update("name", event.target.value); if (!slugTouched) setForm((current) => ({ ...current, slug: slugify(event.target.value) })); }} maxLength={60} /></Field><Field label="链接标识" required><Input value={form.slug} onChange={(event) => { setSlugTouched(true); update("slug", slugify(event.target.value)); }} maxLength={80} /></Field></div>{category && <Field label="父级分类" hint="不选择则为顶级分类"><Select value={form.parentId} onChange={(event) => update("parentId", event.target.value)}><option value="">顶级分类</option>{parentOptions.filter((item) => !invalidParents.has(item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}{item.parentId ? `（${parentName(item)}）` : ""}</option>)}</Select></Field>}<Field label="描述"><Textarea value={form.description} onChange={(event) => update("description", event.target.value)} rows={3} maxLength={300} placeholder="简要说明内容范围" /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="排序值" hint="越小越靠前"><Input type="number" step={1} value={form.sort} onChange={(event) => update("sort", Number(event.target.value))} /></Field><Field label="SEO 别名"><Input value={form.seoAlias} onChange={(event) => update("seoAlias", event.target.value)} maxLength={100} placeholder="可选" /></Field></div>{formError && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-600" role="alert">{formError}</p>}<div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>取消</Button><Button type="submit" loading={saving}>保存</Button></div></form></Modal>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => void remove()} loading={saving} title={`删除${category ? "分类" : "标签"}`} description={<>确定删除 <strong>{deleting?.name}</strong> 吗？{category ? "子分类可能转为顶级分类，关联文章将变为未分类。" : "该标签与文章的关联将同时移除。"} 此操作无法撤销。</>} confirmText="确认删除" />
    </>
  );
}
