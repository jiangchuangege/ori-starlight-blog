"use client";

import { RotateCcw, Sparkles } from "lucide-react";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="section-shell grid min-h-[80vh] place-items-center pt-24 text-center"><div className="glass-panel max-w-lg rounded-[32px] p-10"><Sparkles className="mx-auto mb-5 text-violet-300" size={42} /><p className="text-sm text-cyan-300">500 · STARLIGHT LOST</p><h1 className="mt-3 font-display text-3xl">星光暂时迷路了</h1><p className="mt-4 text-sm leading-7 opacity-60">页面遇到了一点小状况。你的音乐不会因此停止，请稍后再试。</p><button onClick={reset} className="anime-button mt-7"><RotateCcw size={16} />重新点亮</button></div></div>;
}
