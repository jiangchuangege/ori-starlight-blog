"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";

export type GalleryImage = { url: string; alt?: string; caption?: string };

/** 文章内图库渲染：响应式网格、懒加载、点击灯箱、移动端横向滑动兜底。 */
export function PostGalleryBlock({ images, title }: { images: GalleryImage[]; title?: string }) {
  const [active, setActive] = useState<number | null>(null);
  if (!images.length) return null;
  return (
    <figure className="my-6 not-prose">
      {title && <figcaption className="mb-3 text-center text-sm font-medium text-white/70">{title}</figcaption>}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:gap-3">
        {images.map((image, index) => (
          <button
            key={index}
            type="button"
            onClick={() => setActive(index)}
            className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-white/[.03] transition hover:border-violet-300/40 focus-visible:ring-2 focus-visible:ring-violet-300"
            aria-label={`查看图片 ${image.alt || index + 1}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.url}
              alt={image.alt || ""}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
            {image.caption && <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2 py-1.5 text-left text-[10px] text-white/80">{image.caption}</span>}
          </button>
        ))}
      </div>
      <AnimatePresence>
        {active !== null && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="图库预览"
            className="fixed inset-0 z-[90] grid place-items-center bg-black/85 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActive(null)}
          >
            <button className="absolute right-5 top-5 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20" onClick={() => setActive(null)} aria-label="关闭预览"><X size={18} /></button>
            <button className="absolute left-5 top-1/2 -translate-y-1/2 rounded-full bg-white/10 px-3 py-2 text-white/80 transition hover:bg-white/20 disabled:opacity-30" disabled={active === 0} onClick={(e) => { e.stopPropagation(); setActive((i) => (i === null ? i : Math.max(0, i - 1))); }} aria-label="上一张">‹</button>
            <figure className="max-h-[88vh] max-w-5xl" onClick={(e) => e.stopPropagation()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={images[active].url} alt={images[active].alt || ""} className="max-h-[80vh] max-w-full rounded-2xl object-contain" />
              {images[active].caption && <figcaption className="mt-3 text-center text-sm text-white/70">{images[active].caption}</figcaption>}
            </figure>
            <button className="absolute right-5 top-1/2 -translate-y-1/2 rounded-full bg-white/10 px-3 py-2 text-white/80 transition hover:bg-white/20 disabled:opacity-30" disabled={active === images.length - 1} onClick={(e) => { e.stopPropagation(); setActive((i) => (i === null ? i : Math.min(images.length - 1, i + 1))); }} aria-label="下一张">›</button>
          </motion.div>
        )}
      </AnimatePresence>
    </figure>
  );
}
