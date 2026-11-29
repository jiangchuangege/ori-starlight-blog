"use client";

import { MessageCircle, RefreshCw } from "lucide-react";
import { PageHero } from "@/components/page-hero";

export default function GuestbookError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <><PageHero eyebrow="A letter to the island" title="留言板" description="信件暂时没有送达，但这座岛仍然在这里。" /><div className="section-shell"><div className="glass-panel rounded-[28px] px-6 py-16 text-center"><MessageCircle className="mx-auto text-violet-300/50" size={30} /><h2 className="mt-5 font-display text-xl">留言加载失败</h2><p className="mt-3 text-xs leading-6 text-white/40">可能是网络或数据库暂时开了小差，请稍后再试。</p><button onClick={reset} className="ghost-button mt-6 !px-5 !py-2.5 !text-xs"><RefreshCw size={14} />重新加载</button></div></div></>;
}
