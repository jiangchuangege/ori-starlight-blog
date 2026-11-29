"use client";

import { ArrowDown, ArrowUp, Disc3, Edit3, Music2, Play, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { api, normalizeList, Pagination, queryString } from "./api";
import { UploadField } from "./UploadField";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, LoadingState, Modal, PageHeader, PaginationBar, SearchBox, Select, Switch, Textarea, useToast } from "./ui";
import { errorMessage, formatDate } from "./utils";

interface MusicRow { id: string; name: string; artist: string; album: string; cover?: string; src: string; lyrics: string; sort: number; enabled: boolean; playCount: number; createdAt: string; updatedAt: string }
interface MusicForm { name: string; artist: string; album: string; cover: string; src: string; lyrics: string; sort: number; enabled: boolean }
const emptyForm: MusicForm = { name: "", artist: "", album: "", cover: "", src: "", lyrics: "", sort: 0, enabled: true };

export function MusicManager() {
  const params = useSearchParams();
  const [items, setItems] = useState<MusicRow[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, pageSize: 12, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(params.get("search") || "");
  const [search, setSearch] = useState(params.get("search") || "");
  const [enabled, setEnabled] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<MusicRow | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<MusicForm>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<MusicRow | null>(null);
  const [playing, setPlaying] = useState<MusicRow | null>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await api<unknown>(`/music${queryString({ page, pageSize: 12, search, enabled, sort: "sort" })}`);
      const list = normalizeList<MusicRow>(response.data); setItems(list);
      if (response.pagination) setPagination(response.pagination); else setPagination({ page, pageSize: 12, total: list.length, totalPages: 1 });
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, [page, search, enabled]);
  useEffect(() => { void load(); }, [load]);
  const totalRef = useRef(pagination.total);
  totalRef.current = pagination.total;
  const openCreate = useCallback(() => { setEditing(null); setForm({ ...emptyForm, sort: totalRef.current }); setFormError(""); setModalOpen(true); }, []);
  useEffect(() => { if (params.get("create") === "1") openCreate(); }, [params, openCreate]);
  function openEdit(music: MusicRow) { setEditing(music); setForm({ name: music.name, artist: music.artist, album: music.album || "", cover: music.cover || "", src: music.src, lyrics: music.lyrics || "", sort: music.sort, enabled: music.enabled }); setFormError(""); setModalOpen(true); }
  function update<K extends keyof MusicForm>(key: K, value: MusicForm[K]) { setForm((current) => ({ ...current, [key]: value })); setFormError(""); }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) { setFormError("请输入歌曲名称"); return; }
    if (!form.artist.trim()) { setFormError("请输入歌手名称"); return; }
    if (!form.src.trim()) { setFormError("请上传音频或填写音频地址"); return; }
    if (!Number.isInteger(Number(form.sort))) { setFormError("排序值必须是整数"); return; }
    setSaving(true); setFormError("");
    try {
      const payload = { ...form, name: form.name.trim(), artist: form.artist.trim(), album: form.album.trim(), src: form.src.trim(), cover: form.cover || null, sort: Number(form.sort) };
      await api(editing ? `/music/${editing.id}` : "/music", { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) });
      toast(editing ? "歌曲信息已更新" : "歌曲已添加"); setModalOpen(false); await load();
    } catch (reason) { setFormError(errorMessage(reason)); }
    finally { setSaving(false); }
  }
  async function toggle(music: MusicRow) { try { await api(`/music/${music.id}`, { method: "PATCH", body: JSON.stringify({ enabled: !music.enabled }) }); toast(music.enabled ? "歌曲已停用" : "歌曲已启用"); await load(); } catch (reason) { toast(errorMessage(reason), "error"); } }
  async function move(music: MusicRow, direction: -1 | 1) {
    const index = items.findIndex((item) => item.id === music.id); const target = items[index + direction];
    if (!target) return;
    const targetSort = target.sort === music.sort ? music.sort + direction : target.sort;
    try { await Promise.all([api(`/music/${music.id}`, { method: "PATCH", body: JSON.stringify({ sort: targetSort }) }), api(`/music/${target.id}`, { method: "PATCH", body: JSON.stringify({ sort: music.sort }) })]); await load(); }
    catch (reason) { toast(errorMessage(reason), "error"); }
  }
  async function remove() {
    if (!deleting) return; setSaving(true);
    try { await api(`/music/${deleting.id}`, { method: "DELETE" }); toast("歌曲已删除"); setDeleting(null); if (playing?.id === deleting.id) setPlaying(null); await load(); }
    catch (reason) { toast(errorMessage(reason), "error"); }
    finally { setSaving(false); }
  }

  return (
    <>
      <PageHeader title="音乐管理" description="维护站点播放器曲库、歌词与播放顺序。" actions={<Button onClick={openCreate}><Plus className="h-4 w-4" />添加音乐</Button>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row"><SearchBox value={searchInput} onChange={setSearchInput} onSubmit={() => { setPage(1); setSearch(searchInput.trim()); }} placeholder="搜索歌曲、歌手或专辑" className="sm:max-w-sm sm:flex-1" /><Select value={enabled} onChange={(event) => { setEnabled(event.target.value); setPage(1); }} className="sm:w-32" aria-label="筛选启停状态"><option value="">全部状态</option><option value="true">已启用</option><option value="false">已停用</option></Select><Button variant="secondary" onClick={() => { setPage(1); setSearch(searchInput.trim()); }}>查询</Button></div>
        {loading ? <LoadingState rows={7} /> : error ? <ErrorState message={error} retry={load} /> : items.length === 0 ? <EmptyState title="曲库还是空的" description={search || enabled ? "没有找到匹配的歌曲，请调整筛选条件。" : "添加一首喜欢的音乐，让站点拥有属于自己的旋律。"} action={<Button onClick={openCreate}><Plus className="h-4 w-4" />添加音乐</Button>} /> : <><div className="divide-y divide-slate-100">{items.map((music, index) => <article key={music.id} className="flex flex-col gap-4 p-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"><div className="flex min-w-0 flex-1 items-center gap-4"><button onClick={() => setPlaying(music)} className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-violet-100" aria-label={`试听 ${music.name}`}>{music.cover ? <img src={music.cover} alt="" className="h-full w-full object-cover" /> : <Disc3 className="m-4 h-6 w-6 text-violet-400" />}<span className="absolute inset-0 flex items-center justify-center bg-slate-950/40 text-white opacity-0 transition group-hover:opacity-100"><Play className="h-5 w-5 fill-current" /></span></button><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-sm font-semibold text-slate-800">{music.name}</h2>{!music.enabled && <Badge tone="red">已停用</Badge>}</div><p className="mt-1 truncate text-xs text-slate-500">{music.artist}{music.album && ` · ${music.album}`}</p><p className="mt-1 text-[10px] text-slate-400">播放 {music.playCount || 0} 次 · 更新于 {formatDate(music.updatedAt, false)}</p></div></div><div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end"><div className="flex items-center gap-1 rounded-lg bg-slate-50 p-1"><button onClick={() => void move(music, -1)} disabled={index === 0} className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-violet-600 disabled:opacity-30" aria-label={`上移 ${music.name}`}><ArrowUp className="h-3.5 w-3.5" /></button><span className="w-8 text-center text-xs text-slate-400">{music.sort}</span><button onClick={() => void move(music, 1)} disabled={index === items.length - 1} className="rounded p-1.5 text-slate-400 hover:bg-white hover:text-violet-600 disabled:opacity-30" aria-label={`下移 ${music.name}`}><ArrowDown className="h-3.5 w-3.5" /></button></div><Switch checked={music.enabled} onChange={() => void toggle(music)} label={`${music.enabled ? "停用" : "启用"} ${music.name}`} /><div className="flex gap-1"><Button size="icon" variant="ghost" onClick={() => openEdit(music)} aria-label={`编辑 ${music.name}`}><Edit3 className="h-4 w-4" /></Button><Button size="icon" variant="ghost" className="text-rose-500 hover:bg-rose-50" onClick={() => setDeleting(music)} aria-label={`删除 ${music.name}`}><Trash2 className="h-4 w-4" /></Button></div></div></article>)}</div><PaginationBar page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} onChange={setPage} /></>}
      </Card>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "编辑音乐" : "添加音乐"} description="音频和封面可先上传到媒体库，也可以填写已有的外链。" size="lg"><form onSubmit={submit} className="p-5"><div className="grid gap-5 md:grid-cols-2"><Field label="歌曲名称" required><Input value={form.name} onChange={(event) => update("name", event.target.value)} maxLength={120} placeholder="例如：群星闪耀时" /></Field><Field label="歌手" required><Input value={form.artist} onChange={(event) => update("artist", event.target.value)} maxLength={120} placeholder="歌手或艺术家" /></Field><Field label="专辑"><Input value={form.album} onChange={(event) => update("album", event.target.value)} maxLength={160} placeholder="所属专辑（可选）" /></Field><Field label="排序值" hint="数值越小越靠前"><Input type="number" step={1} value={form.sort} onChange={(event) => update("sort", Number(event.target.value))} /></Field></div><div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"><Field label="音频地址" required><Input value={form.src} onChange={(event) => update("src", event.target.value)} placeholder="https://…/music.mp3" /></Field><UploadField accept="audio/mpeg,audio/mp3,audio/ogg,audio/wav,audio/mp4,audio/webm" label="上传音频文件" onUploaded={(media) => update("src", media.url)} className="mt-3" /></div><div className="mt-5 grid gap-5 md:grid-cols-[160px_1fr]"><div>{form.cover ? <img src={form.cover} alt="封面预览" className="aspect-square w-full rounded-xl object-cover" /> : <div className="flex aspect-square items-center justify-center rounded-xl bg-slate-100 text-slate-300"><Music2 className="h-10 w-10" /></div>}<UploadField accept="image/jpeg,image/png,image/webp" label="上传封面" onUploaded={(media) => update("cover", media.url)} className="mt-3 [&_button]:w-full" /><Input value={form.cover} onChange={(event) => update("cover", event.target.value)} placeholder="封面 URL" className="mt-2 text-xs" aria-label="封面地址" /></div><Field label="歌词" hint="支持 LRC 时间轴或纯文本"><Textarea value={form.lyrics} onChange={(event) => update("lyrics", event.target.value)} rows={8} placeholder="[00:00.00] 第一句歌词…" className="font-mono text-xs" /></Field></div><div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3"><div><p className="text-sm font-medium text-slate-700">启用这首音乐</p><p className="text-xs text-slate-400">停用后不会出现在前台播放器中</p></div><Switch checked={form.enabled} onChange={(value) => update("enabled", value)} label="启用音乐" /></div>{formError && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-600" role="alert">{formError}</p>}<div className="mt-6 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>取消</Button><Button type="submit" loading={saving}>{editing ? "保存修改" : "添加音乐"}</Button></div></form></Modal>
      <Modal open={!!playing} onClose={() => setPlaying(null)} title={playing?.name || "试听"} description={playing ? `${playing.artist}${playing.album ? ` · ${playing.album}` : ""}` : undefined} size="sm">{playing && <div className="p-6"><div className="mx-auto mb-6 h-48 w-48 overflow-hidden rounded-2xl bg-violet-100 shadow-xl">{playing.cover ? <img src={playing.cover} alt={`${playing.name} 封面`} className="h-full w-full object-cover" /> : <Disc3 className="m-16 h-16 w-16 animate-spin-slow text-violet-400" />}</div><audio src={playing.src} controls autoPlay className="w-full">你的浏览器不支持音频播放。</audio>{playing.lyrics && <details className="mt-5"><summary className="cursor-pointer text-sm font-medium text-slate-600">查看歌词</summary><pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-xs leading-6 text-slate-500">{playing.lyrics}</pre></details>}</div>}</Modal>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => void remove()} loading={saving} title="删除音乐" description={<>确定从曲库删除 <strong>{deleting?.name}</strong> 吗？删除后前台播放器将无法播放此歌曲。</>} confirmText="确认删除" />
    </>
  );
}
