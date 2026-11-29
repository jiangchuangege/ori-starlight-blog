"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, LogOut, User as UserIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type SessionUser = { id: string; username: string; email?: string; role?: string; status?: string; avatar?: string | null };

export function UserMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => { if (!cancelled && body?.data) setUser(body.data); })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  async function logout() {
    setLoggingOut(true);
    try { await fetch("/api/v1/auth/logout", { method: "POST" }); } catch { /* ignore */ }
    setUser(null); setOpen(false); setLoggingOut(false);
    router.refresh();
  }

  if (!ready) return <span className="grid h-9 w-9 place-items-center" aria-hidden />;

  if (!user) {
    return (
      <Link href="/login" className="group flex h-9 items-center gap-1.5 rounded-full px-2.5 text-white/70 transition hover:bg-white/10 hover:text-white" aria-label="登录">
        <span className="relative grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-white/5 text-white/70 transition group-hover:border-violet-300/40 group-hover:text-white">
          <UserIcon size={17} />
          <i className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-violet-400 shadow-[0_0_8px_#a78bfa]" />
        </span>
      </Link>
    );
  }

  const initial = (user.username || "U").slice(0, 1).toUpperCase();
  const isAdmin = user.role === "admin";

  return (
    <div className="relative" ref={wrapperRef}>
      <button onClick={() => setOpen((v) => !v)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 transition hover:border-violet-300/40 hover:text-white" aria-label="账户菜单" aria-expanded={open}>
        {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full rounded-full object-cover" /> : <span className="text-xs font-semibold">{initial}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }} transition={{ duration: 0.16 }} className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-white/10 bg-[#13162e]/95 shadow-2xl backdrop-blur-2xl">
            <div className="border-b border-white/10 px-4 py-3">
              <p className="truncate text-sm font-medium text-white">{user.username}</p>
              {user.email && <p className="truncate text-[11px] text-white/40">{user.email}</p>}
            </div>
            <div className="p-2">
              <Link href="/me" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-white/70 transition hover:bg-white/8 hover:text-white"><UserIcon size={15} />个人中心</Link>
              {isAdmin && <Link href="/admin" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-white/70 transition hover:bg-white/8 hover:text-white"><LayoutDashboard size={15} />管理后台</Link>}
              <button onClick={logout} disabled={loggingOut} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-rose-200 transition hover:bg-rose-400/10 disabled:opacity-50"><LogOut size={15} />{loggingOut ? "退出中…" : "退出登录"}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
