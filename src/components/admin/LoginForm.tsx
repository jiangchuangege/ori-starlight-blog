"use client";

import { motion } from "framer-motion";
import { Eye, EyeOff, KeyRound, LoaderCircle, MoonStar, ShieldCheck, UserRound } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "./api";
import { cx, errorMessage as apiErrorMessage } from "./utils";

export function LoginForm() {
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("admin:remembered-user");
    if (saved) {
      setUsername(saved);
      setRemember(true);
    }
    const reason = searchParams.get("reason");
    if (reason === "expired") setError("会话已过期，请重新登录。");
    if (reason === "disabled") setError("当前账号不可用，请联系管理员。");
  }, [searchParams]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!username.trim() || !password) {
      setError("请输入用户名和密码。");
      return;
    }
    setLoading(true);
    try {
      await api("/auth/login", { method: "POST", body: JSON.stringify({ username: username.trim(), password, remember }) });
      if (remember) localStorage.setItem("admin:remembered-user", username.trim());
      else localStorage.removeItem("admin:remembered-user");
      const requested = searchParams.get("next");
      const destination = requested && requested.startsWith("/admin") && !requested.startsWith("//") ? requested : "/admin";
      window.location.replace(destination);
    } catch (reason) {
      setError(apiErrorMessage(reason));
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 text-slate-800">
      <div className="absolute inset-0 bg-[url('/images/poster.jpg')] bg-cover bg-center" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/75 via-slate-950/45 to-fuchsia-950/70" aria-hidden="true" />
      <motion.div aria-hidden="true" className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-violet-500/25 blur-[100px]" animate={{ scale: [1, 1.2, 1], opacity: [0.35, 0.6, 0.35] }} transition={{ duration: 8, repeat: Infinity }} />
      <motion.div aria-hidden="true" className="absolute -right-20 bottom-0 h-96 w-96 rounded-full bg-cyan-400/20 blur-[110px]" animate={{ scale: [1.1, 0.9, 1.1] }} transition={{ duration: 10, repeat: Infinity }} />
      {[0, 1, 2, 3, 4].map((item) => <motion.span key={item} aria-hidden="true" className="absolute h-1.5 w-1.5 rounded-full bg-white/70 shadow-[0_0_14px_white]" style={{ left: `${12 + item * 19}%`, top: `${15 + (item % 3) * 27}%` }} animate={{ y: [0, -18, 0], opacity: [0.25, 0.9, 0.25] }} transition={{ duration: 4 + item, repeat: Infinity, delay: item * 0.5 }} />)}

      <motion.section initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }} className="relative grid w-full max-w-4xl overflow-hidden rounded-[28px] border border-white/25 bg-white/75 shadow-2xl shadow-indigo-950/40 backdrop-blur-2xl md:grid-cols-[1.05fr_1fr]">
        <div className="relative hidden overflow-hidden bg-gradient-to-br from-violet-950/90 via-indigo-950/85 to-slate-950/90 p-10 text-white md:flex md:flex-col md:justify-between">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10" />
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative">
            <div className="mb-8 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-inner"><MoonStar className="h-6 w-6 text-violet-200" /></div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-violet-300">Ori Starlight</p>
            <h1 className="text-3xl font-bold leading-tight">在星光与代码之间，<br />守护你的小小世界。</h1>
            <p className="mt-5 max-w-sm text-sm leading-7 text-indigo-200/75">内容、灵感与每一段珍贵回响，都在这里被妥善安放。</p>
          </div>
          <div className="relative flex items-center gap-3 text-xs text-indigo-200/70"><ShieldCheck className="h-4 w-4 text-emerald-300" />加密会话 · 安全访问 · 权限隔离</div>
        </div>

        <div className="p-7 sm:p-10 md:p-12">
          <div className="mb-8 md:hidden"><div className="mb-4 inline-flex rounded-2xl bg-violet-600 p-3 text-white"><MoonStar className="h-6 w-6" /></div><p className="text-xs font-semibold tracking-[0.25em] text-violet-600">ORI STARLIGHT</p></div>
          <h2 className="text-2xl font-bold text-slate-900">欢迎回来</h2>
          <p className="mt-2 text-sm text-slate-500">登录管理控制台，继续今天的创作。</p>
          <form className="mt-8 space-y-5" onSubmit={submit} noValidate>
            {error && <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</motion.div>}
            <label className="block space-y-2"><span className="text-sm font-medium text-slate-700">用户名</span><span className="relative block"><UserRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input autoFocus autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} disabled={loading} className="h-12 w-full rounded-xl border border-white/70 bg-white/75 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" placeholder="请输入管理员账号" aria-label="用户名" /></span></label>
            <label className="block space-y-2"><span className="text-sm font-medium text-slate-700">密码</span><span className="relative block"><KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading} className="h-12 w-full rounded-xl border border-white/70 bg-white/75 pl-10 pr-11 text-sm outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100" placeholder="请输入登录密码" aria-label="密码" /><button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-violet-600" aria-label={showPassword ? "隐藏密码" : "显示密码"}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>
            <div className="flex items-center justify-between"><label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600"><button type="button" role="checkbox" aria-checked={remember} onClick={() => setRemember((value) => !value)} className={cx("flex h-5 w-5 items-center justify-center rounded-md border transition", remember ? "border-violet-600 bg-violet-600 text-white" : "border-slate-300 bg-white")}>{remember && <span className="text-xs">✓</span>}</button>记住我</label><span className="text-xs text-slate-400">仅限受信任的设备</span></div>
            <button type="submit" disabled={loading} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-sm font-semibold text-white shadow-lg shadow-violet-500/25 outline-none transition hover:-translate-y-0.5 hover:shadow-xl focus:ring-4 focus:ring-violet-200 disabled:translate-y-0 disabled:opacity-70">{loading ? <><LoaderCircle className="h-4 w-4 animate-spin" />正在验证身份…</> : "进入管理控制台"}</button>
          </form>
          <p className="mt-8 text-center text-xs text-slate-400">Ori Starlight · 让每一份热爱都有归处</p>
        </div>
      </motion.section>
    </main>
  );
}
