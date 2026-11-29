"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, normalizeList } from "./api";
import { Button, Card, ConfirmDialog, Field, Input, LoadingState, Modal, useToast } from "./ui";
import { errorMessage } from "./utils";

type GalleryImage = { url: string; alt: string; caption: string };
type GalleryRow = { id: string; title: string; images: string; sort: number };

function parseImages(raw: string): GalleryImage[] {
  try {
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      return arr
        .filter((item): item is { url: string; alt?: string; caption?: string } => Boolean(item) && typeof item.url === "string")
        .map((item) => ({ url: item.url, alt: item.alt || "", caption: item.caption || "" }));
    }
  } catch {
    /* 忽略解析失败 */
  }
  return [];
}

export function GalleryManager({ postId, onInsert }: { postId?: string; onInsert?: (marker: string) => void }) {
  const { toast } = useToast();
  const [galleries, setGalleries] = useState<GalleryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GalleryRow | null>(null);
  const [title, setTitle] = useState("");
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryRow | null>(null);

  async function load() {
    if (!postId) return;
    setLoading(true);
    try {
      const response = await api<unknown>(`/posts/${postId}/galleries`);
      setGalleries(normalizeList<GalleryRow>(response.data));
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  function openCreate() {
    setEditing(null);
    setTitle("");
    setImages([{ url: "", alt: "", caption: "" }]);
    setModalOpen(true);
  }

  function openEdit(gallery: GalleryRow) {
    setEditing(gallery);
    setTitle(gallery.title || "");
    setImages(parseImages(gallery.images));
    setModalOpen(true);
  }

  async function save() {
    if (!postId) return;
    const cleanImages = images.map((image) => ({ ...image, url: image.url.trim() })).filter((image) => image.url);
    if (cleanImages.length === 0) {
      toast("至少需要一张有效图片");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api(`/posts/${postId}/galleries/${editing.id}`, { method: "PATCH", body: JSON.stringify({ title, images: cleanImages }) });
        toast("图库已更新");
      } else {
        await api(`/posts/${postId}/galleries`, { method: "POST", body: JSON.stringify({ title, images: cleanImages }) });
        toast("图库已创建");
      }
      setModalOpen(false);
      await load();
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function remove(gallery: GalleryRow) {
    if (!postId) return;
    setBusy(gallery.id);
    try {
      await api(`/posts/${postId}/galleries/${gallery.id}`, { method: "DELETE" });
      toast("图库已删除");
      setDeleteTarget(null);
      await load();
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  async function move(gallery: GalleryRow, direction: -1 | 1) {
    if (!postId) return;
    const sorted = [...galleries].sort((a, b) => a.sort - b.sort);
    const index = sorted.findIndex((item) => item.id === gallery.id);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const other = sorted[target];
    setBusy(gallery.id);
    try {
      await api(`/posts/${postId}/galleries/${gallery.id}`, { method: "PATCH", body: JSON.stringify({ sort: other.sort }) });
      await api(`/posts/${postId}/galleries/${other.id}`, { method: "PATCH", body: JSON.stringify({ sort: gallery.sort }) });
      await load();
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  function updateImage(index: number, patch: Partial<GalleryImage>) {
    setImages((prev) => prev.map((image, i) => (i === index ? { ...image, ...patch } : image)));
  }
  function addImage() {
    setImages((prev) => [...prev, { url: "", alt: "", caption: "" }]);
  }
  function removeImage(index: number) {
    setImages((prev) => prev.filter((_, i) => i !== index));
  }
  function moveImage(index: number, direction: -1 | 1) {
    setImages((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  const sorted = [...galleries].sort((a, b) => a.sort - b.sort);
  const markerFor = (index: number) => "\n```gallery\n{\"index\":" + index + "}\n```\n";

  if (!postId) {
    return (
      <Card className="p-5">
        <h2 className="mb-2 text-sm font-semibold text-slate-800">文章图库</h2>
        <p className="text-xs leading-relaxed text-slate-400">保存文章后可创建、排序图库，并把 gallery 标记插入正文对应位置。</p>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-800">文章图库</h2>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />新建
        </Button>
      </div>
      <p className="mb-3 text-xs leading-relaxed text-slate-400">在正文插入 gallery 标记即可渲染；标记按 index 对应下方图库顺序。</p>

      {loading ? (
        <LoadingState rows={3} />
      ) : sorted.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">还没有图库，点击「新建」添加。</div>
      ) : (
        <ul className="space-y-2">
          {sorted.map((gallery, index) => {
            const imgs = parseImages(gallery.images);
            return (
              <li key={gallery.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-700">{gallery.title || `图库 #${index + 1}`}</p>
                    <p className="text-xs text-slate-400">{imgs.length} 张 · index {index}</p>
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <button onClick={() => void move(gallery, -1)} disabled={index === 0 || busy === gallery.id} className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 disabled:opacity-30" aria-label="上移图库">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => void move(gallery, 1)} disabled={index === sorted.length - 1 || busy === gallery.id} className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 disabled:opacity-30" aria-label="下移图库">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {imgs.length > 0 && (
                  <div className="mt-2 flex gap-1 overflow-x-auto">
                    {imgs.slice(0, 6).map((image, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={image.url} alt={image.alt || ""} className="h-10 w-10 shrink-0 rounded-md object-cover" />
                    ))}
                    {imgs.length > 6 && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs text-slate-400">+{imgs.length - 6}</span>}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {onInsert && (
                    <Button size="sm" variant="secondary" onClick={() => onInsert(markerFor(index))}>
                      插入正文
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => openEdit(gallery)}>
                    编辑
                  </Button>
                  <button onClick={() => setDeleteTarget(gallery)} disabled={busy === gallery.id} className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-rose-600 transition hover:bg-rose-50 disabled:opacity-40">
                    删除
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "编辑图库" : "新建图库"} description="标题可选；至少一张图片，单个图库最多 30 张。" size="lg">
        <div className="space-y-4 p-5">
          <Field label="标题（可选）">
            <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} placeholder="例如：旅行随拍" />
          </Field>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">图片</span>
              <Button size="sm" variant="secondary" onClick={addImage}>
                <Plus className="h-3.5 w-3.5" />添加图片
              </Button>
            </div>
            <div className="space-y-2">
              {images.map((image, index) => (
                <div key={index} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-slate-200 p-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input value={image.url} onChange={(event) => updateImage(index, { url: event.target.value })} placeholder="图片地址（/uploads/... 或 https://）" />
                    <Input value={image.alt} onChange={(event) => updateImage(index, { alt: event.target.value })} placeholder="alt 描述（可选）" />
                    <Input value={image.caption} onChange={(event) => updateImage(index, { caption: event.target.value })} placeholder="说明文字（可选）" />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <button onClick={() => moveImage(index, -1)} disabled={index === 0} className="rounded p-1 text-slate-400 transition hover:bg-slate-100 disabled:opacity-30" aria-label="上移图片">
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => moveImage(index, 1)} disabled={index === images.length - 1} className="rounded p-1 text-slate-400 transition hover:bg-slate-100 disabled:opacity-30" aria-label="下移图片">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => removeImage(index)} className="rounded p-1 text-rose-500 transition hover:bg-rose-50" aria-label="删除图片">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {images.length === 0 && <div className="py-4 text-center text-xs text-slate-400">点击「添加图片」</div>}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              取消
            </Button>
            <Button loading={saving} onClick={() => void save()}>
              {editing ? "保存" : "创建"}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && void remove(deleteTarget)}
        danger
        title="删除图库"
        description={`确定删除「${deleteTarget?.title || "该图库"}」吗？此操作不可撤销，正文中的 gallery 标记会显示为缺失提示。`}
        confirmText="删除"
      />
    </Card>
  );
}
