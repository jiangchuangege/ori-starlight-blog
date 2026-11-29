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
  /** 首屏大图设为 true，视频将直接自动播放（如文章详情页封面） */
  eager?: boolean;
  /** 设为 true 时视频只加载首帧、不自动播放（适合后台小缩略图，省流量） */
  static?: boolean;
  /**
   * 列表/卡片场景：默认只显示首帧，鼠标悬停才播放，移开暂停；
   * 触屏设备进入视口才播放。用于避免列表页多个视频同时解码导致卡顿。
   */
  hoverPlay?: boolean;
};

// 全局最多允许一个封面视频同时解码，避免首页/列表页多个视频一起播放把 CPU/GPU 打满。
let activeVideo: HTMLVideoElement | null = null;

function playExclusive(video: HTMLVideoElement) {
  if (activeVideo && activeVideo !== video) activeVideo.pause();
  activeVideo = video;
  video.play().catch(() => { /* 自动播放被拦截时静默降级 */ });
}

function pauseVideo(video: HTMLVideoElement) {
  video.pause();
  if (activeVideo === video) activeVideo = null;
}

// 桌面端（有精确指针、支持悬停）才用「悬停播放」；触屏改用「进入视口播放」。
function supportsHover() {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * 统一封面渲染：
 * - 视频（mp4/webm/...）→ <video> 静音循环。
 *   - eager：直接自动播放（文章详情页封面）。
 *   - hoverPlay：默认首帧，桌面悬停播放、移开暂停；触屏进入视口播放（同一时刻只播一个）。
 *   - static：只显示首帧不播放（后台缩略图）。
 *   - 其余：进入视口才播放，离开暂停。
 * - 其余（jpg/png/gif/webp 动图）→ <img>，动图由浏览器原生播放，静态图保持静态。
 */
export function CoverMedia({ src, alt = "", className, loading = "lazy", fetchPriority, eager = false, static: isStatic = false, hoverPlay = false }: CoverMediaProps) {
  const resolved = asset(src);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!isVideoUrl(resolved) || isStatic) return;
    const video = videoRef.current;
    if (!video) return;

    const onVisibility = () => { if (document.hidden) pauseVideo(video); };
    document.addEventListener("visibilitychange", onVisibility);

    let cleanup: (() => void) | undefined;

    if (eager) {
      playExclusive(video);
      cleanup = () => pauseVideo(video);
    } else if (hoverPlay) {
      if (supportsHover()) {
        // 悬停播放的触发区域：优先用祖先 [data-cover-hover]（整张卡片），
        // 这样鼠标停在标题/文字区域也能播放，而不只是停在封面上。
        const host = video.closest("[data-cover-hover]") as HTMLElement | null;
        const target: HTMLElement = host || video;
        const enter = () => playExclusive(video);
        const leave = () => pauseVideo(video);
        target.addEventListener("pointerenter", enter);
        target.addEventListener("pointerleave", leave);
        video.addEventListener("focus", enter);
        video.addEventListener("blur", leave);
        cleanup = () => {
          target.removeEventListener("pointerenter", enter);
          target.removeEventListener("pointerleave", leave);
          video.removeEventListener("focus", enter);
          video.removeEventListener("blur", leave);
          pauseVideo(video);
        };
      } else if (typeof IntersectionObserver !== "undefined") {
        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) playExclusive(video);
              else pauseVideo(video);
            }
          },
          { threshold: 0.6 },
        );
        observer.observe(video);
        cleanup = () => { observer.disconnect(); pauseVideo(video); };
      } else {
        cleanup = () => pauseVideo(video);
      }
    } else if (typeof IntersectionObserver === "undefined") {
      playExclusive(video);
      cleanup = () => pauseVideo(video);
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) playExclusive(video);
            else pauseVideo(video);
          }
        },
        { threshold: 0.15 },
      );
      observer.observe(video);
      cleanup = () => { observer.disconnect(); pauseVideo(video); };
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      cleanup?.();
    };
  }, [resolved, eager, isStatic, hoverPlay]);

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
        // 仅加载元数据时部分浏览器不绘制首帧，这里轻推一下时间轴让它显示封面帧
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (video.currentTime === 0) {
            try { video.currentTime = 0.001; } catch { /* ignore */ }
          }
        }}
      />
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={resolved} alt={alt} className={className} loading={loading} fetchPriority={fetchPriority} decoding="async" />;
}
