"use client";

import { ArrowDown, BookOpen, Pause, Play } from "lucide-react";
import { usePlayer } from "./music-provider";

export function HeroActions() {
  const player = usePlayer();
  return <><div className="mt-9 flex flex-wrap justify-center gap-3"><a href="#latest" className="anime-button"><BookOpen size={17} />开始阅读</a><button onClick={player.toggle} className="ghost-button">{player.playing ? <Pause size={16} /> : <Play size={16} />}{player.playing ? "暂停星屿电台" : "听见森林"}</button></div><a href="#latest" aria-label="向下阅读" className="absolute bottom-10 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-[9px] uppercase tracking-[.3em] text-white/35 transition hover:text-white"><span>Scroll</span><ArrowDown size={16} className="animate-bounce" /></a></>;
}
