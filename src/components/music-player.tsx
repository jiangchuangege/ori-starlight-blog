"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Disc3, ListMusic, Loader2, Music2, Pause, Play, Repeat, Repeat1, RotateCcw, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";
import { usePlayer } from "./music-provider";
import { formatPlayerTime, parseLyrics } from "./player-utils";

export function MusicPlayer() {
  const player = usePlayer();
  const lyricRef = useRef<HTMLDivElement>(null);
  const lyrics = parseLyrics(player.current?.lyrics);
  const activeLyric = lyrics.reduce((active, line, index) => line.time <= player.currentTime ? index : active, 0);

  useEffect(() => {
    lyricRef.current?.children[activeLyric]?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeLyric]);

  if (!player.enabled || !player.current) return null;
  const ModeIcon = player.mode === "random" ? Shuffle : player.mode === "loop" ? Repeat1 : Repeat;
  const progress = player.duration ? (player.currentTime / player.duration) * 100 : 0;

  return <>
    <motion.div layout initial={{ y: 70, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: .5, type: "spring", damping: 20 }} className="fixed bottom-5 right-5 z-40 max-md:bottom-0 max-md:left-0 max-md:right-0">
      <div className="relative flex w-[330px] items-center gap-3 overflow-hidden rounded-[22px] border border-white/15 bg-[#11142d]/80 p-3 text-white shadow-[0_16px_60px_rgba(0,0,0,.35)] backdrop-blur-2xl max-md:w-full max-md:rounded-none max-md:border-x-0 max-md:border-b-0 max-md:px-4 max-md:py-2.5">
        <div className="absolute inset-x-0 top-0 h-[2px] bg-white/10"><div className="h-full bg-gradient-to-r from-violet-400 to-cyan-300" style={{ width: `${progress}%` }} /></div>
        <button onClick={() => player.setExpanded(true)} className="relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-cyan-300" aria-label="展开音乐播放器">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={player.current.cover || "/images/poster.jpg"} alt={`${player.current.name} 封面`} className={`h-11 w-11 rounded-full border-2 border-white/20 object-cover ${player.playing ? "animate-spin-slow" : ""}`} />
          <span className="absolute inset-0 m-auto h-3 w-3 rounded-full bg-[#11142d]" />
        </button>
        <button className="min-w-0 flex-1 text-left" onClick={() => player.setExpanded(true)}>
          <span className="block truncate text-sm font-medium">{player.current.name}</span>
          <span className="mt-0.5 block truncate text-[11px] text-white/50">{player.error || player.current.artist}</span>
        </button>
        <button onClick={player.previous} className="player-icon max-md:hidden" aria-label="上一首"><SkipBack size={16} /></button>
        <button onClick={player.toggle} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-400 shadow-lg shadow-violet-500/25 transition hover:scale-105" aria-label={player.playing ? "暂停" : "播放"}>
          {player.loading ? <Loader2 size={17} className="animate-spin" /> : player.playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} className="ml-0.5" fill="currentColor" />}
        </button>
        <button onClick={player.next} className="player-icon max-md:hidden" aria-label="下一首"><SkipForward size={16} /></button>
        <button onClick={() => player.setExpanded(true)} className="player-icon md:hidden" aria-label="播放列表"><ListMusic size={18} /></button>
      </div>
    </motion.div>

    <AnimatePresence>
      {player.expanded && <>
        <motion.button aria-label="关闭播放器" className="fixed inset-0 z-50 bg-[#050718]/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => player.setExpanded(false)} />
        <motion.section role="dialog" aria-modal="true" aria-label="星屿音乐播放器" initial={{ opacity: 0, y: 50, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 30, scale: .98 }} className="fixed bottom-5 right-5 z-50 flex max-h-[82vh] w-[440px] flex-col overflow-hidden rounded-[28px] border border-white/15 bg-[#10132b]/95 text-white shadow-2xl backdrop-blur-3xl max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[88dvh] max-md:w-full max-md:rounded-b-none">
          <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2"><Disc3 size={18} className="text-cyan-300" /><strong>星屿电台</strong><span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-white/45">{player.tracks.length} 首</span></div>
            <button className="player-icon" onClick={() => player.setExpanded(false)} aria-label="收起"><ChevronDown size={20} /></button>
          </header>
          <div className="grid grid-cols-[112px_1fr] gap-4 p-5 pb-3">
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={player.current.cover || "/images/poster.jpg"} alt="当前歌曲封面" className={`h-28 w-28 rounded-2xl object-cover shadow-xl ${player.playing ? "animate-float" : ""}`} />
              <span className="absolute -right-2 -top-2 rounded-full bg-violet-500 p-1.5"><Music2 size={12} /></span>
            </div>
            <div ref={lyricRef} className="h-28 overflow-y-auto scroll-smooth px-1 text-center [mask-image:linear-gradient(transparent,black_25%,black_75%,transparent)]">
              {lyrics.length ? lyrics.map((line, index) => <p key={`${line.time}-${index}`} onClick={() => player.seek(line.time)} className={`cursor-pointer py-1.5 text-xs leading-5 transition ${index === activeLyric ? "scale-105 font-medium text-cyan-300" : "text-white/35 hover:text-white/70"}`}>{line.text || "♪"}</p>) : <div className="grid h-full place-items-center text-xs text-white/40">纯音乐 · 让思绪随星光漂流</div>}
            </div>
          </div>
          <div className="px-5">
            <div className="mb-1 flex items-end justify-between"><div><h2 className="font-medium">{player.current.name}</h2><p className="mt-1 text-xs text-white/45">{player.current.artist} {player.current.album && `· ${player.current.album}`}</p></div><span className="text-[10px] tabular-nums text-white/40">{formatPlayerTime(player.currentTime)} / {formatPlayerTime(player.duration)}</span></div>
            <input aria-label="播放进度" type="range" min={0} max={player.duration || 100} step={0.1} value={Math.min(player.currentTime, player.duration || 100)} onChange={(event) => player.seek(Number(event.target.value))} className="player-range mt-3 w-full" style={{ "--range-progress": `${progress}%` } as React.CSSProperties} />
            {player.error && <div className="mt-2 flex items-center justify-between rounded-lg bg-rose-400/10 px-3 py-2 text-xs text-rose-200"><span>{player.error}</span><button onClick={player.retry} className="ml-2 flex items-center gap-1 whitespace-nowrap text-white"><RotateCcw size={12} />重试</button></div>}
            <div className="mt-3 flex items-center justify-between">
              <button onClick={player.cycleMode} className={`player-icon ${player.mode !== "sequence" ? "text-cyan-300" : ""}`} aria-label={`播放模式：${player.mode}`} title="列表循环 / 单曲循环 / 随机"><ModeIcon size={18} /></button>
              <div className="flex items-center gap-5"><button className="player-icon" onClick={player.previous} aria-label="上一首"><SkipBack size={20} /></button><button onClick={player.toggle} className="grid h-12 w-12 place-items-center rounded-full bg-white text-[#17152f] shadow-lg transition hover:scale-105" aria-label={player.playing ? "暂停" : "播放"}>{player.loading ? <Loader2 className="animate-spin" size={20} /> : player.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} className="ml-1" fill="currentColor" />}</button><button className="player-icon" onClick={player.next} aria-label="下一首"><SkipForward size={20} /></button></div>
              <div className="group flex items-center gap-2"><button className="player-icon" onClick={player.toggleMute} aria-label={player.muted ? "取消静音" : "静音"}>{player.muted || player.volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button><input aria-label="音量" type="range" min={0} max={1} step={0.01} value={player.muted ? 0 : player.volume} onChange={(event) => player.setVolume(Number(event.target.value))} className="player-range w-0 opacity-0 transition-all group-hover:w-16 group-hover:opacity-100 group-focus-within:w-16 group-focus-within:opacity-100" /></div>
            </div>
            <p className="mt-3 text-center text-[10px] text-white/25">空格 播放 / 暂停 · Alt + ← → 切歌 · Alt + ↑ ↓ 音量</p>
          </div>
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto border-t border-white/10 px-3 py-3">
            {player.tracks.map((track, index) => <button key={track.id} onClick={() => player.select(index)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${index === player.currentIndex ? "bg-violet-400/15 text-cyan-200" : "text-white/60 hover:bg-white/5 hover:text-white"}`}>
              <span className="w-4 text-center text-[10px]">{index === player.currentIndex && player.playing ? <Disc3 size={14} className="animate-spin-slow" /> : index + 1}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={track.cover || "/images/poster.jpg"} alt="" className="h-8 w-8 rounded-lg object-cover" loading="lazy" />
              <span className="min-w-0 flex-1"><span className="block truncate text-xs">{track.name}</span><span className="mt-0.5 block truncate text-[10px] opacity-50">{track.artist}</span></span>
              {index === player.currentIndex && <span className="text-[9px] uppercase tracking-wider">Playing</span>}
            </button>)}
          </div>
        </motion.section>
      </>}
    </AnimatePresence>
  </>;
}
