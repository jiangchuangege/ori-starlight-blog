"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCw, Video, VideoOff } from "lucide-react";
import { asset } from "./assets";

type Sources = { video: string; poster: string; mobilePoster: string };
type BatteryManager = EventTarget & { level: number; charging: boolean };

const defaultSources: Sources = {
  video: asset("/videos/bg.mp4?v=2"),
  poster: asset("/images/bg-poster.jpg"),
  mobilePoster: asset("/images/bg-poster-mobile.jpg"),
};

function resolveSources(initial?: Partial<Sources>): Sources {
  return {
    video: asset(initial?.video) || defaultSources.video,
    poster: asset(initial?.poster) || defaultSources.poster,
    mobilePoster: asset(initial?.mobilePoster) || defaultSources.mobilePoster,
  };
}

/**
 * 固定全屏背景视频。性能要点：
 * 1. 不在视频上叠加 backdrop-filter（会强制每帧重栅格化，是卡顿主因），改用静态渐变遮罩保证文字可读。
 * 2. 标签页切到后台 / 不可见时暂停视频，回到前台再恢复，避免后台持续解码。
 * 3. 自动播放延迟到首屏渲染之后（requestIdleCallback），不阻塞首屏。
 * 4. 移动端、省电/省流、减少动效偏好下只显示 poster，不加载视频。
 * 5. 用户可在 localStorage 永久关闭背景视频（可访问性）。
 */
export function VideoBackground({ initialSources }: { initialSources?: Partial<Sources> } = {}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mobile, setMobile] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [connectionConstrained, setConnectionConstrained] = useState(false);
  const [powerSaver, setPowerSaver] = useState(false);
  const [paused, setPaused] = useState(false);
  const [needsInteraction, setNeedsInteraction] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [userDisabled, setUserDisabled] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [sources, setSources] = useState<Sources>(() => resolveSources(initialSources));
  const [configured, setConfigured] = useState(false);
  const [mobileEnabled, setMobileEnabled] = useState(false);
  const [respectReducedMotion, setRespectReducedMotion] = useState(true);
  const [overlayOpacity, setOverlayOpacity] = useState(0.74);
  const [preload, setPreload] = useState<"none" | "metadata" | "auto">("none");
  const posterOnly = (mobile && !mobileEnabled) || (reduced && respectReducedMotion) || connectionConstrained || powerSaver;

  useEffect(() => {
    const mqMobile = window.matchMedia("(max-width: 768px)");
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean; effectiveType?: string } }).connection;
    const compute = () => {
      setMobile(mqMobile.matches);
      setReduced(mqReduced.matches);
      setConnectionConstrained(Boolean(connection?.saveData || /(?:^|-)[23]g$/.test(connection?.effectiveType || "")));
    };
    compute();
    mqMobile.addEventListener("change", compute);
    mqReduced.addEventListener("change", compute);
    connection?.addEventListener("change", compute);

    let disabled = false;
    try { disabled = localStorage.getItem("ori-bg-video") === "off"; } catch { /* ignore */ }
    setUserDisabled(disabled);

    fetch("/api/v1/settings?public=true")
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        const data = body?.data || {};
        if (typeof data.backgroundEnabled === "string" || typeof data.backgroundEnabled === "boolean") {
          setEnabled(data.backgroundEnabled !== "false" && data.backgroundEnabled !== false);
        }
        setSources((current) => ({
          video: asset(data.backgroundVideo) || current.video,
          poster: asset(data.backgroundPoster) || current.poster,
          mobilePoster: asset(data.mobilePoster) || current.mobilePoster,
        }));
        setMobileEnabled(data.backgroundMobileEnabled === "true" || data.backgroundMobileEnabled === true);
        setRespectReducedMotion(data.backgroundReducedMotion !== "false" && data.backgroundReducedMotion !== false);
        const opacity = Number(data.backgroundOverlayOpacity);
        if (Number.isFinite(opacity)) setOverlayOpacity(Math.max(0, Math.min(1, opacity)));
        if (["none", "metadata", "auto"].includes(data.backgroundPreload)) setPreload(data.backgroundPreload);
      })
      .catch(() => undefined)
      .finally(() => setConfigured(true));

    return () => {
      mqMobile.removeEventListener("change", compute);
      mqReduced.removeEventListener("change", compute);
      connection?.removeEventListener("change", compute);
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let battery: BatteryManager | undefined;
    const update = () => setPowerSaver(Boolean(battery && !battery.charging && battery.level <= 0.2));
    const navigatorWithBattery = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
    navigatorWithBattery.getBattery?.().then((manager) => {
      if (disposed) return;
      battery = manager;
      update();
      battery.addEventListener("levelchange", update);
      battery.addEventListener("chargingchange", update);
    }).catch(() => undefined);
    return () => {
      disposed = true;
      battery?.removeEventListener("levelchange", update);
      battery?.removeEventListener("chargingchange", update);
    };
  }, []);

  // 标签页可见性：后台暂停，前台恢复
  useEffect(() => {
    const onVisibility = () => {
      const video = videoRef.current;
      if (!video) return;
      if (document.hidden) {
        if (!video.paused) { video.pause(); }
      } else if (!paused && !posterOnly && enabled && !userDisabled && !failed) {
        video.play().catch(() => { setNeedsInteraction(true); console.warn("[background-video] autoplay blocked"); });
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [paused, posterOnly, enabled, userDisabled, failed]);

  // 延迟自动播放到首屏之后（requestIdleCallback 不可用时回退到 setTimeout）
  useEffect(() => {
    if (!configured || posterOnly || paused || !enabled || userDisabled || failed) return;
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let idleHandle = 0;
    const ric = window as unknown as { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (h: number) => void };
    const start = () => {
      setReady(true);
      raf = window.requestAnimationFrame(() => {
        videoRef.current?.play().catch(() => { setNeedsInteraction(true); console.warn("[background-video] playback failed"); });
      });
    };
    if (typeof ric.requestIdleCallback === "function") {
      idleHandle = ric.requestIdleCallback(start);
    } else {
      timer = setTimeout(start, 300);
    }
    return () => {
      if (timer) clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      if (idleHandle) ric.cancelIdleCallback?.(idleHandle);
    };
  }, [configured, posterOnly, paused, enabled, userDisabled, failed, sources.video]);

  const showVideo = ready && !posterOnly && enabled && !userDisabled && !failed;
  const showFireflies = showVideo && !paused && !needsInteraction;

  // 视频播放时标记 <html data-bg-video="playing">，让 CSS 禁用叠加层的 backdrop-filter，
  // 避免 header/footer/播放器在动态视频上每帧重采样模糊区域导致滚动/操作卡顿。
  useEffect(() => {
    const root = document.documentElement;
    if (showVideo) root.dataset.bgVideo = "playing";
    else delete root.dataset.bgVideo;
    return () => { delete root.dataset.bgVideo; };
  }, [showVideo]);

  const toggle = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (video.paused) {
        await video.play();
        setPaused(false);
        setNeedsInteraction(false);
      } else {
        video.pause();
        setPaused(true);
      }
    } catch {
      setNeedsInteraction(true);
    }
  };

  const toggleUserDisabled = () => {
    const next = !userDisabled;
    setUserDisabled(next);
    try { localStorage.setItem("ori-bg-video", next ? "off" : "on"); } catch { /* ignore */ }
    if (!next) setFailed(false);
  };

  return (
    <div className="fixed inset-0 -z-20 overflow-hidden bg-[#090b23] [contain:strict]">
      {/* 移动端：同图模糊铺满，主图完整显示，避免竖屏下变成巨大特写 */}
      <picture>
        <source media="(max-width: 768px)" srcSet={sources.mobilePoster} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sources.poster}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-75 blur-2xl md:hidden"
          decoding="async"
        />
      </picture>
      {/* 移动端 contain 完整可见；桌面端 cover 全屏铺满 */}
      <picture>
        <source media="(max-width: 768px)" srcSet={sources.mobilePoster} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={sources.poster}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-contain object-center md:object-cover"
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      {showVideo && (
        <video
          ref={videoRef}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-contain object-center transition-opacity duration-1000 md:object-cover"
          src={sources.video}
          poster={sources.poster}
          muted
          autoPlay
          loop
          playsInline
          preload={preload}
          disablePictureInPicture
          onCanPlay={() => setNeedsInteraction(false)}
          onError={() => { setFailed(true); console.warn("[background-video] media loading failed"); }}
        />
      )}
      {/* 亮色主题下铺一层粉色柔雾，让深色文字在画面之上保持可读 */}
      <div className="theme-light-scrim pointer-events-none absolute inset-0" aria-hidden="true" />
      {/* 静态渐变遮罩：保证文字对比度，不使用 backdrop-filter 以免拖累视频帧 */}
      <div className="theme-bg-overlay absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(88,86,214,.10),rgba(7,9,28,.74)_80%)] dark:bg-[radial-gradient(circle_at_50%_0%,rgba(88,86,214,.14),rgba(7,9,28,.80)_80%)]" style={{ opacity: overlayOpacity }} />
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60">
        {showFireflies && Array.from({ length: 6 }).map((_, index) => (
          <i key={index} className="firefly" style={{ left: `${10 + index * 14}%`, animationDelay: `${index * -1.7}s`, animationDuration: `${9 + index % 4}s` }} />
        ))}
      </div>

      {enabled && !posterOnly && (
        <div className="pointer-events-auto fixed bottom-6 left-6 z-10 flex items-center gap-1.5 max-md:hidden">
          {!failed && (
            <button
              onClick={toggle}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-2 text-xs text-white/80 transition hover:bg-black/70"
              aria-label={paused ? "播放背景视频" : "暂停背景视频"}
            >
              {paused || needsInteraction ? <Play size={14} /> : <Pause size={14} />}
              {needsInteraction ? "点击播放背景" : paused ? "唤醒森林" : "森林呼吸中"}
            </button>
          )}
          {failed && (
            <button onClick={() => { setFailed(false); setNeedsInteraction(false); }} className="flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-2 text-xs text-white" aria-label="重试背景视频">
              <RotateCw size={13} />重试背景
            </button>
          )}
          <button
            onClick={toggleUserDisabled}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white/70 transition hover:bg-black/70"
            aria-label={userDisabled ? "开启背景动画" : "关闭背景动画"}
            title={userDisabled ? "已关闭背景动画（省流/省电），点击开启" : "关闭背景动画（不影响音乐）"}
          >
            {userDisabled ? <VideoOff size={14} /> : <Video size={14} />}
          </button>
        </div>
      )}
    </div>
  );
}
