"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Maximize, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

let mermaidInitialized = false;

const MIN_SCALE = 0.5;
const MAX_SCALE = 8;

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/** 从 svg 字符串里提取 viewBox 的宽高比（width / height），用于 contain 适配 */
function getViewBoxRatio(svg: string): number {
  const m = svg.match(/viewBox=["']([\d.\s]+)["']/);
  if (!m) return 16 / 9;
  const parts = m[1].trim().split(/\s+/).map(Number);
  if (parts.length < 4 || !parts[2] || !parts[3]) return 16 / 9;
  return parts[2] / parts[3];
}

/**
 * 渲染 Mermaid 代码块为 SVG，并支持点击放大查看（滚轮缩放 + 拖动平移）。
 * - 动态 import mermaid，只在页面出现 mermaid 图时才加载，不影响首屏。
 * - 渲染失败时回退显示源码，保证文章可读性。
 * - 同一页面多个图各自使用唯一 id，互不干扰。
 */
export function MermaidBlock({ chart }: { chart: string }) {
  // useId 含冒号（如 :r0:），mermaid 的 id 不允许，清洗一下
  const safeId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  // 放大查看器状态
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState({ s: 1, x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [baseSize, setBaseSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setSvg("");

    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        if (!mermaidInitialized) {
          const isDark =
            typeof document !== "undefined" &&
            (document.documentElement.classList.contains("dark") ||
              matchMedia("(prefers-color-scheme: dark)").matches);
          mermaid.initialize({
            startOnLoad: false,
            theme: isDark ? "dark" : "default",
            securityLevel: "strict",
            fontFamily: "inherit",
          });
          mermaidInitialized = true;
        }
        const { svg } = await mermaid.render(`mmd-${safeId}`, chart);
        if (!cancelled) setSvg(svg);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chart, safeId]);

  const zoomBy = useCallback((factor: number) => {
    setZoom((z) => ({ ...z, s: clamp(z.s * factor, MIN_SCALE, MAX_SCALE) }));
  }, []);
  const reset = useCallback(() => setZoom({ s: 1, x: 0, y: 0 }), []);

  const onWheel = useCallback(
    (e: React.WheelEvent) => {
      e.stopPropagation();
      zoomBy(e.deltaY > 0 ? 1 / 1.15 : 1.15);
    },
    [zoomBy],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    dragRef.current = { startX: e.clientX, startY: e.clientY, baseX: zoom.x, baseY: zoom.y };
    setDragging(true);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    setZoom((z) => ({ ...z, x: d.baseX + (e.clientX - d.startX), y: d.baseY + (e.clientY - d.startY) }));
  };
  const endDrag = (e: React.PointerEvent) => {
    dragRef.current = null;
    setDragging(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // ESC 关闭；打开时锁定背景滚动并重置缩放
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  // 打开查看器时，按 viewBox 比例把图 contain 到 90vw × 78vh，得到最大化的基础尺寸
  useEffect(() => {
    if (!open || !svg) return;
    const ratio = getViewBoxRatio(svg);
    const calc = () => {
      const maxW = window.innerWidth * 0.9;
      const maxH = window.innerHeight * 0.78;
      let w = maxW;
      let h = w / ratio;
      if (h > maxH) {
        h = maxH;
        w = h * ratio;
      }
      setBaseSize({ w: Math.round(w), h: Math.round(h) });
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, [open, svg]);

  if (error) {
    return (
      <div className="not-prose my-4 overflow-x-auto rounded-lg border border-red-400/30 bg-red-500/5 p-3">
        <p className="mb-2 text-xs text-red-300">Mermaid 图渲染失败：{error}</p>
        <pre className="text-xs text-white/70">
          <code>{chart}</code>
        </pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="my-4 rounded-lg border border-white/10 bg-white/5 p-6 text-center text-sm text-white/40">
        正在渲染架构图…
      </div>
    );
  }

  return (
    <>
      {/* 正文中的缩略图：点击放大 */}
      <div className="mermaid-diagram group not-prose relative my-6 overflow-x-auto" title="点击放大查看架构图">
        <div
          className="cursor-zoom-in rounded-lg border border-white/10 bg-white/[0.02] transition-opacity hover:opacity-95"
          onClick={() => setOpen(true)}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <button
          onClick={() => setOpen(true)}
          className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-white/10 bg-black/60 px-2 py-1 text-xs text-white/70 opacity-0 backdrop-blur transition hover:text-white group-hover:opacity-100 focus:opacity-100"
          aria-label="放大查看架构图"
        >
          <Maximize size={13} /> 放大
        </button>
      </div>

      {/* 放大查看器：滚轮缩放 + 拖动平移 */}
      {open && (
        <div
          className="fixed inset-0 z-[90] flex flex-col bg-black"
          role="dialog"
          aria-modal="true"
          aria-label="架构图放大查看"
          onClick={() => setOpen(false)}
        >
          {/* svg 撑满已精确计算尺寸的容器，按 viewBox 比例渲染 */}
          <style>{`.mermaid-viewer-svg svg{width:100%!important;height:100%!important;display:block;}`}</style>
          <div
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-xs text-white/50">滚轮缩放 · 拖动平移 · ESC 关闭</div>
            <div className="flex items-center gap-1">
              <button onClick={() => zoomBy(1 / 1.25)} className="rounded-lg bg-white/10 p-2 transition hover:bg-white/20" aria-label="缩小">
                <ZoomOut size={16} />
              </button>
              <span className="w-14 text-center text-sm tabular-nums text-white/80">{Math.round(zoom.s * 100)}%</span>
              <button onClick={() => zoomBy(1.25)} className="rounded-lg bg-white/10 p-2 transition hover:bg-white/20" aria-label="放大">
                <ZoomIn size={16} />
              </button>
              <button onClick={reset} className="rounded-lg bg-white/10 p-2 transition hover:bg-white/20" aria-label="重置缩放">
                <RotateCcw size={16} />
              </button>
              <button onClick={() => setOpen(false)} className="ml-1 rounded-lg bg-white/10 p-2 transition hover:bg-white/20" aria-label="关闭">
                <X size={16} />
              </button>
            </div>
          </div>
          <div
            className="relative flex-1 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onWheel={onWheel}
          >
            <div
              className="flex h-full w-full items-center justify-center select-none"
              style={{ cursor: dragging ? "grabbing" : "grab", touchAction: "none" }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <div
                className="mermaid-viewer-svg"
                style={{
                  width: baseSize?.w,
                  height: baseSize?.h,
                  transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`,
                  transformOrigin: "center center",
                  transition: dragging ? "none" : "transform 0.15s ease",
                }}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
