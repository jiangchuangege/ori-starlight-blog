import Link from "next/link";
import { Clock3, KeyRound, Wrench } from "lucide-react";

export default function MaintenancePage() {
  return <div className="section-shell grid min-h-[85vh] place-items-center pt-28"><div className="glass-panel max-w-xl rounded-[32px] p-10 text-center"><Wrench className="mx-auto text-cyan-300" size={42} /><h1 className="mt-6 font-display text-3xl">星屿正在修整中</h1><p className="mt-4 text-sm leading-7 opacity-60">精灵们正在修补星桥，预计很快恢复。你可以先听听音乐，或稍后再来。</p><p className="mt-5 flex items-center justify-center gap-2 text-xs opacity-45"><Clock3 size={14} />预计恢复时间：请关注站点通知</p><Link href="/admin/login" className="ghost-button mt-7"><KeyRound size={15} />管理员入口</Link></div></div>;
}
