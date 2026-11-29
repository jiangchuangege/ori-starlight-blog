"use client";

import { useEffect, useRef } from "react";
import { isVideoUrl } from "@/lib/cover-media";
import { asset } from "./assets";

type CoverMediaProps = {
  src: string | null | undefined;
  alt?: string;
  className?: string;
  /** 透传给 <img>，视频忽略 */
  loading?: "lazy" | "eager";
  /** 透传给 <img>，视频忽略 */
  fetchPriority?: "high" | "low" | "auto";
  /** 首屏大图设为 true，视频将不依赖滚动可视区、直接播放 */
  eager?: boolean;
  /** 设为 true 时视频只加载首帧、不自动播放（适合后台小缩略图，省流量） */
  static?: boolean;
};

/**
 * 统一封面渲染：
 * - 视频（mp4/webm/...）→ <video> 静音循环，进入视口才播放，离开视口暂停（省流量/省电）。
 *   static 时只显示首帧不播放。
 * - 其余（jpg/png/gif/webp 动图）→ <img>，动图由浏览器原生播放，静态图保持静态。
 */
export function CoverMedia({ src, alt = "", className, loading = "lazy", fetchPriority, eager = false, static: isStatic = false }: CoverMediaProps) {
  const resolved = asset(src);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!isVideoUrl(resolved) || isStatic) return;
    const video = videoRef.current;
    if (!video) return;
    if (eager || typeof IntersectionObserver === "undefined") {
      video.play().catch(() => { /* 自动播放被拦截时静默降级 */ });
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) video.play().catch(() => undefined);
          else video.pause();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [resolved, eager, isStatic]);

  if (isVideoUrl(resolved)) {
    return (
      <video
        ref={videoRef}
        src={resolved}
        aria-label={alt}
        className={className}
        muted
        loop
        playsInline
        preload="metadata"
        autoPlay={eager && !isStatic}
      />
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={resolved} alt={alt} className={className} loading={loading} fetchPriority={fetchPriority} />;
}
