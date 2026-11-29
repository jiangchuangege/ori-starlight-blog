"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { MusicTrack } from "@/types";
import { nextTrackIndex } from "./player-utils";
import { asset } from "./assets";

type PlayMode = "sequence" | "loop" | "random";
type PlayerContextValue = {
  tracks: MusicTrack[];
  currentIndex: number;
  current?: MusicTrack;
  playing: boolean;
  loading: boolean;
  error: string;
  volume: number;
  muted: boolean;
  mode: PlayMode;
  currentTime: number;
  duration: number;
  expanded: boolean;
  enabled: boolean;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  select: (index: number) => void;
  seek: (time: number) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  cycleMode: () => void;
  setExpanded: (value: boolean) => void;
  retry: () => void;
};

const fallbackTrack: MusicTrack = {
  id: "ori-forest-echo",
  name: "Ori · 森林回声",
  artist: "Ori",
  album: "星屿原声",
  cover: asset("/images/poster.jpg"),
  src: asset("/music/ori-forest-echo.mp3"),
  lyrics: "[00:00.00]森林在星光下轻轻呼吸\n[00:04.00]风穿过树叶，唤醒沉睡的精灵\n[00:08.00]愿每一次抵达，都有微光相迎",
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

// 模块级单例：客户端路由切换时组件可能重新挂载，但音频元素必须复用，
// 否则每次跳页都会重新加载音频，出现“停顿 + 缓冲”。
const sharedPlayer: { audio: HTMLAudioElement | null; playing: boolean; time: number } = { audio: null, playing: false, time: 0 };

export function MusicProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const restoredTime = useRef(0);
  const countedTrack = useRef("");
  const [tracks, setTracks] = useState<MusicTrack[]>([fallbackTrack]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [volume, setVolumeState] = useState(0.55);
  const [muted, setMuted] = useState(false);
  const [mode, setMode] = useState<PlayMode>("sequence");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const current = tracks[currentIndex];

  useEffect(() => {
    if (currentIndex >= tracks.length) setCurrentIndex(0);
  }, [currentIndex, tracks.length]);

  useEffect(() => {
    const audio = sharedPlayer.audio ?? new Audio();
    sharedPlayer.audio = audio;
    audio.preload = "metadata";
    audioRef.current = audio;
    if (sharedPlayer.time > 0) restoredTime.current = sharedPlayer.time;
    if (sharedPlayer.playing) setPlaying(true);
    try {
      const saved = JSON.parse(localStorage.getItem("ori-player-state") || "{}");
      if (typeof saved.volume === "number") setVolumeState(Math.max(0, Math.min(1, saved.volume)));
      if (typeof saved.index === "number") setCurrentIndex(Math.max(0, saved.index));
      if (typeof saved.time === "number") restoredTime.current = saved.time;
      if (["sequence", "loop", "random"].includes(saved.mode)) setMode(saved.mode);
    } catch { /* Ignore malformed private local state. */ }

    Promise.all([
      fetch("/api/v1/music?pageSize=100").then((r) => r.ok ? r.json() : Promise.reject(new Error("music"))),
      fetch("/api/v1/settings?public=true").then((r) => r.ok ? r.json() : null).catch(() => null),
    ]).then(([musicBody, settingBody]) => {
      const list = musicBody?.data?.items || musicBody?.data;
      if (Array.isArray(list) && list.length) {
        const enabledTracks = list.filter((track: MusicTrack) => track.enabled !== false).map((track: MusicTrack) => ({ ...track, src: asset(track.src), cover: asset(track.cover) }));
        if (enabledTracks.length) setTracks(enabledTracks);
      }
      const settings = settingBody?.data || {};
      if (settings.playerEnabled === "false") setEnabled(false);
      const configuredVolume = Number(settings.defaultVolume);
      if (!localStorage.getItem("ori-player-state") && Number.isFinite(configuredVolume)) setVolumeState(Math.max(0, Math.min(1, configuredVolume)));
      if (settings.defaultPlayMode && ["sequence", "loop", "random"].includes(settings.defaultPlayMode)) setMode(settings.defaultPlayMode);
    }).catch(() => undefined);
    return () => {
      // 不销毁音频元素：保留播放进度，客户端路由切换后继续播放。
      sharedPlayer.playing = !audio.paused;
      sharedPlayer.time = audio.currentTime;
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
  }, [volume, muted]);

  useEffect(() => {
    localStorage.setItem("ori-player-state", JSON.stringify({ volume, index: currentIndex, time: currentTime, mode }));
  }, [volume, currentIndex, currentTime, mode]);

  // 首次访问自动播放：先尝试带声音播放；被浏览器拦截时改为静音播放，
  // 并在用户第一次交互（点击/按键/触摸）时恢复声音。
  const autoplayAttempted = useRef(false);
  useEffect(() => {
    if (autoplayAttempted.current || !enabled) return;
    const audio = audioRef.current;
    if (!audio || !current?.src || !tracks.length) return;
    try {
      if (localStorage.getItem("ori-player-paused") === "1") return;
    } catch { /* ignore */ }
    autoplayAttempted.current = true;
    const unlock = () => {
      const element = audioRef.current;
      if (!element) return;
      element.muted = false;
      setMuted(false);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
    audio.play().then(() => setPlaying(true)).catch(() => {
      audio.muted = true;
      setMuted(true);
      audio.play().then(() => {
        setPlaying(true);
        window.addEventListener("pointerdown", unlock, { once: true });
        window.addEventListener("keydown", unlock, { once: true });
        window.addEventListener("touchstart", unlock, { once: true });
      }).catch(() => setPlaying(false));
    });
  }, [enabled, tracks.length, current?.src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current?.src) return;
    setError("");
    setCurrentTime(0);
    setDuration(0);
    if (audio.getAttribute("src") !== current.src) {
      audio.src = current.src;
      audio.load();
    }
    if (playing) audio.play().catch(() => {
      setPlaying(false);
      setError("浏览器需要一次点击后才能播放音乐");
    });
  }, [current?.id, current?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = useCallback(() => {
    if (!tracks.length) return;
    const index = nextTrackIndex(currentIndex, tracks.length, mode);
    if (index === currentIndex && mode === "loop" && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setError("播放失败，请重试"));
    } else if (index >= 0) setCurrentIndex(index);
  }, [currentIndex, mode, tracks.length]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    setCurrentIndex((index) => tracks.length ? (index - 1 + tracks.length) % tracks.length : 0);
  }, [tracks.length]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => { setCurrentTime(audio.currentTime); sharedPlayer.time = audio.currentTime; };
    const onMetadata = () => {
      setDuration(audio.duration || 0);
      if (restoredTime.current > 0 && restoredTime.current < audio.duration) {
        audio.currentTime = restoredTime.current;
        restoredTime.current = 0;
      }
    };
    const onPlay = () => {
      setPlaying(true); setLoading(false); setError("");
      sharedPlayer.playing = true;
      if (current && countedTrack.current !== current.id) {
        countedTrack.current = current.id;
        fetch(`/api/v1/music/${current.id}/play`, { method: "POST" }).catch(() => undefined);
      }
    };
    const onPause = () => { setPlaying(false); sharedPlayer.playing = false; };
    const onWaiting = () => setLoading(true);
    const onCanPlay = () => setLoading(false);
    const onEnded = () => next();
    const onError = () => {
      setLoading(false);
      setPlaying(false);
      setError("音频加载失败，请检查网络或稍后重试");
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMetadata);
    audio.addEventListener("durationchange", onMetadata);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMetadata);
      audio.removeEventListener("durationchange", onMetadata);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [next, current]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (!audio.paused) {
      audio.pause();
      // 手动暂停后，下次访问不再自动播放
      try { localStorage.setItem("ori-player-paused", "1"); } catch { /* ignore */ }
    } else {
      if (!audio.src) audio.src = current.src;
      setLoading(true);
      audio.play().then(() => {
        try { localStorage.removeItem("ori-player-paused"); } catch { /* ignore */ }
      }).catch(() => {
        setLoading(false);
        setError("无法播放此音频，请重试或切换曲目");
      });
    }
  }, [current]);

  const select = useCallback((index: number) => {
    if (index < 0 || index >= tracks.length) return;
    if (index === currentIndex) {
      audioRef.current?.play().catch(() => setError("播放失败，请重试"));
    } else {
      setCurrentIndex(index);
      setPlaying(true);
    }
  }, [currentIndex, tracks.length]);

  const setVolume = useCallback((value: number) => setVolumeState(Math.max(0, Math.min(1, value))), []);
  const cycleMode = useCallback(() => setMode((value) => value === "sequence" ? "loop" : value === "loop" ? "random" : "sequence"), []);
  const retry = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    setError("");
    audio.src = current.src;
    audio.load();
    audio.play().catch(() => setError("重试失败，请检查音频地址与网络"));
  }, [current]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable || !enabled) return;
      if (event.code === "Space") { event.preventDefault(); toggle(); }
      if (event.key === "ArrowRight" && event.altKey) next();
      if (event.key === "ArrowLeft" && event.altKey) previous();
      if (event.key === "ArrowUp" && event.altKey) { event.preventDefault(); setVolume(volume + 0.05); }
      if (event.key === "ArrowDown" && event.altKey) { event.preventDefault(); setVolume(volume - 0.05); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled, next, previous, setVolume, toggle, volume]);

  const value = useMemo<PlayerContextValue>(() => ({
    tracks, currentIndex, current, playing, loading, error, volume, muted, mode, currentTime, duration, expanded, enabled,
    toggle, next, previous, select,
    seek: (time) => { if (audioRef.current && Number.isFinite(time)) audioRef.current.currentTime = Math.max(0, Math.min(duration || time, time)); },
    setVolume, toggleMute: () => setMuted((value) => !value), cycleMode, setExpanded, retry,
  }), [tracks, currentIndex, current, playing, loading, error, volume, muted, mode, currentTime, duration, expanded, enabled, toggle, next, previous, select, setVolume, cycleMode, retry]);

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error("usePlayer must be used inside MusicProvider");
  return context;
}
