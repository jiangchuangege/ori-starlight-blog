"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import { formatDate } from "./utils";

export type GalleryPhoto = {
  id: string;
  url: string;
  thumbnail: string;
  title: string;
  description: string;
  createdAt: string;
  album: string | null;
};

export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  const [current, setCurrent] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const active = current === null ? null : photos[current];
  const isOpen = current !== null;
  const photoCount = photos.length;

  const open = (index: number) => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    setCurrent(index);
  };
  const close = () => setCurrent(null);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCurrent(null);
      if (event.key === "ArrowRight") setCurrent((index) => index === null ? null : (index + 1) % photoCount);
      if (event.key === "ArrowLeft") setCurrent((index) => index === null ? null : (index - 1 + photoCount) % photoCount);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previousFocus.current?.focus();
    };
  }, [isOpen, photoCount]);

  if (!photos.length) {
    return <div className="glass-panel rounded-[28px] px-6 py-16 text-center"><Camera className="mx-auto text-violet-300/45" size={30} /><h2 className="mt-5 font-display text-xl">这卷胶片还是空白</h2><p className="mt-3 text-xs leading-6 text-white/40">当前相册还没有照片，换一个相册看看，或等待下一次快门。</p></div>;
  }

  return <>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {photos.map((photo, index) => <article key={photo.id} className="glass-panel card-shine group overflow-hidden rounded-[24px]">
        <button type="button" onClick={() => open(index)} className="relative block aspect-[4/3] w-full overflow-hidden text-left" aria-label={`查看照片：${photo.title || photo.album || `第 ${index + 1} 张`}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.thumbnail} alt={photo.title || photo.description || `${photo.album || "星屿"}相册照片`} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
          <span className="absolute inset-0 bg-gradient-to-t from-[#0b0e24]/85 via-transparent to-transparent opacity-80" />
          <span className="absolute right-4 top-4 grid h-9 w-9 translate-y-1 place-items-center rounded-full bg-black/25 text-white opacity-0 backdrop-blur-xl transition group-hover:translate-y-0 group-hover:opacity-100"><Expand size={15} /></span>
          <span className="absolute bottom-4 left-4 right-4"><span className="block truncate font-display text-base text-white">{photo.title || "未命名光影"}</span>{photo.album && <span className="mt-1 block text-[10px] text-cyan-100/60">{photo.album}</span>}</span>
        </button>
        <div className="p-5"><p className="line-clamp-2 min-h-10 text-xs leading-5 text-white/45">{photo.description || "快门替时间留下了一枚小小书签。"}</p><time className="mt-3 block text-[10px] text-white/25" dateTime={photo.createdAt}>收录于 {formatDate(photo.createdAt)}</time></div>
      </article>)}
    </div>

    {active && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#050615]/95 p-4 backdrop-blur-2xl sm:p-8" role="dialog" aria-modal="true" aria-label={`照片浏览：${active.title || "未命名光影"}`} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <button ref={closeRef} type="button" onClick={close} className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full border border-white/15 bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white sm:right-7 sm:top-7" aria-label="关闭照片灯箱"><X size={20} /></button>
      {photos.length > 1 && <><button type="button" onClick={() => setCurrent((current! - 1 + photos.length) % photos.length)} className="absolute left-2 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/25 text-white/70 backdrop-blur-xl transition hover:bg-white/15 hover:text-white sm:left-6" aria-label="上一张照片"><ChevronLeft size={22} /></button><button type="button" onClick={() => setCurrent((current! + 1) % photos.length)} className="absolute right-2 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-black/25 text-white/70 backdrop-blur-xl transition hover:bg-white/15 hover:text-white sm:right-6" aria-label="下一张照片"><ChevronRight size={22} /></button></>}
      <figure className="flex max-h-full w-full max-w-6xl flex-col items-center overflow-y-auto py-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={active.url} alt={active.title || active.description || "放大的相册照片"} className="max-h-[70vh] max-w-full rounded-2xl object-contain shadow-2xl" />
        <figcaption className="mt-5 max-w-2xl px-10 text-center sm:px-16"><h2 className="font-display text-xl text-white">{active.title || "未命名光影"}</h2>{active.description && <p className="mt-3 text-xs leading-6 text-white/50">{active.description}</p>}<p className="mt-3 text-[10px] text-white/30">{active.album ? `${active.album} · ` : ""}收录于 {formatDate(active.createdAt)} · {current! + 1} / {photos.length}</p><p className="mt-2 hidden text-[10px] text-white/20 sm:block">可使用 Esc 关闭，左右方向键切换照片</p></figcaption>
      </figure>
    </div>}
  </>;
}
