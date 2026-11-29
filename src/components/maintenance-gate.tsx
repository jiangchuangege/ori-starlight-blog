"use client";

import Link from "next/link";
import { KeyRound, Sparkles, Wrench } from "lucide-react";
import { useEffect, useState } from "react";

export function MaintenanceGate({ children }: { children: React.ReactNode }) {
  const [maintenance, setMaintenance] = useState<{ enabled: boolean; message: string; recovery: string }>({ enabled: false, message: "", recovery: "" });
  useEffect(() => {
    fetch("/api/v1/settings?public=true").then((response) => response.ok ? response.json() : null).then((body) => {
      const data = body?.data || {};
      setMaintenance({ enabled: data.maintenanceMode === "true", message: data.maintenanceMessage || "", recovery: data.estimatedRecovery || "" });
    }).catch(() => undefined);
  }, []);
  if (!maintenance.enabled) return children;
  return <div className="section-shell grid min-h-[85vh] place-items-center pt-28"><div className="glass-panel max-w-xl rounded-[32px] p-10 text-center"><div className="relative mx-auto grid h-20 w-20 place-items-center rounded-[28px] bg-violet-400/10"><Wrench className="text-cyan-300" size={35} /><Sparkles className="absolute -right-2 -top-2 animate-pulse text-violet-300" size={18} /></div><h1 className="mt-6 font-display text-3xl">星屿正在修整中</h1><p className="mt-4 text-sm leading-7 opacity-60">{maintenance.message || "精灵们正在修补星桥。所有数据都已妥善保存，请稍后再来。"}</p>{maintenance.recovery && <p className="mt-4 text-xs text-cyan-300">预计恢复：{maintenance.recovery}</p>}<Link href="/admin/login" className="ghost-button mt-7"><KeyRound size={15} />管理员入口</Link></div></div>;
}
