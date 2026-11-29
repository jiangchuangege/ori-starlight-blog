import Link from "next/link";
import { CloudOff, Home } from "lucide-react";

export default function OfflinePage() {
  return <div className="section-shell grid min-h-[85vh] place-items-center pt-28"><div className="glass-panel max-w-lg rounded-[32px] p-10 text-center"><CloudOff className="mx-auto text-violet-300" size={42} /><h1 className="mt-6 font-display text-3xl">与星屿的连接暂时断开</h1><p className="mt-4 text-sm leading-7 opacity-60">当前处于离线状态。已经缓存的图片和音乐仍可使用，联网后再来看看新内容吧。</p><Link href="/" className="anime-button mt-7"><Home size={16} />尝试返回首页</Link></div></div>;
}
