"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle, Lock, Mail, Sparkles, User } from "lucide-react";

const OAUTH_ERROR_TEXT: Record<string, string> = {
  oauth_unavailable: "第三方登录暂未开启或未配置",
  oauth_state: "登录状态已失效，请重试",
  oauth_denied: "已取消 QQ 授权",
  oauth_failed: "QQ 登录失败，请稍后重试",
};

export function AccountForms({
  registrationEnabled,
  qqEnabled,
  nextPath,
  oauthError,
  pending,
}: {
  registrationEnabled: boolean;
  qqEnabled: boolean;
  nextPath: string;
  oauthError: string | null;
  pending: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(pending ? "QQ 登录成功，账号正在等待管理员审核，通过后即可登录。" : "");
  const [error, setError] = useState(oauthError ? OAUTH_ERROR_TEXT[oauthError] || "QQ 登录失败，请稍后重试" : "");
  function update(key: keyof typeof form, value: string) { setForm((current) => ({ ...current, [key]: value })); setError(""); }
  function switchMode(next: "login" | "register") { setMode(next); setError(""); setMessage(""); setShowPassword(false); }
  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, remember }) });
      const body = await response.json() as { message?: string; data?: { message?: string; role?: string; status?: string } };
      if (!response.ok) throw new Error(body.message || "操作失败");
      if (body.data?.status === "pending") { setMessage(body.data.message || "注册已提交，请等待审核"); setLoading(false); return; }
      const destination = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : body.data?.role === "user" ? "/me/favorites" : "/admin";
      router.replace(destination); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "网络异常，请稍后重试"); setLoading(false); }
  }
  const isLogin = mode === "login";
  const inputCls = "w-full rounded-xl border border-white/15 bg-white/[.07] py-3 pl-10 pr-4 text-sm text-white placeholder-white/45 outline-none transition focus:border-violet-300 focus:bg-white/[.1] focus:ring-2 focus:ring-violet-400/25";
  return (
    <div className="glass-panel mx-auto w-full max-w-md rounded-[28px] border border-white/15 p-7 shadow-2xl backdrop-blur-2xl md:p-9" style={{ background: "rgba(10, 13, 36, 0.86)" }}>
      <div className="mb-6 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-gradient-to-br from-violet-500/40 to-cyan-400/25 text-violet-100 shadow-lg shadow-violet-500/20"><Sparkles size={20} /></span>
        <div>
          <h1 className="font-display text-xl text-white">{isLogin ? "登录星屿" : "创建账号"}</h1>
          <p className="mt-0.5 text-xs text-white/60">{isLogin ? "欢迎回来，继续你的星光旅程" : "加入星屿，收藏属于你的微光"}</p>
        </div>
      </div>

      {registrationEnabled && (
        <div className="mb-6 flex gap-1 rounded-2xl bg-white/[.06] p-1 ring-1 ring-white/10" role="tablist" aria-label="切换登录或注册">
          <button type="button" onClick={() => switchMode("login")} role="tab" aria-selected={isLogin} className={`flex-1 rounded-xl px-4 py-2 text-sm transition ${isLogin ? "bg-violet-500 text-white shadow-lg shadow-violet-500/25" : "text-white/60 hover:text-white"}`}>登录</button>
          <button type="button" onClick={() => switchMode("register")} role="tab" aria-selected={!isLogin} className={`flex-1 rounded-xl px-4 py-2 text-sm transition ${!isLogin ? "bg-violet-500 text-white shadow-lg shadow-violet-500/25" : "text-white/60 hover:text-white"}`}>注册</button>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-white/75">用户名</span>
          <span className="relative block">
            <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50" />
            <input value={form.username} onChange={(event) => update("username", event.target.value)} autoComplete="username" required minLength={2} maxLength={30} placeholder="请输入用户名" className={inputCls} />
          </span>
        </label>

        {mode === "register" && (
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-white/75">邮箱</span>
            <span className="relative block">
              <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50" />
              <input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} autoComplete="email" required maxLength={254} placeholder="用于找回密码" className={inputCls} />
            </span>
          </label>
        )}

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-white/75">密码</span>
          <span className="relative block">
            <Lock size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50" />
            <input type={showPassword ? "text" : "password"} value={form.password} onChange={(event) => update("password", event.target.value)} autoComplete={isLogin ? "current-password" : "new-password"} required minLength={mode === "register" ? 12 : 1} maxLength={128} placeholder="请输入密码" className={`${inputCls} pr-11`} />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "隐藏密码" : "显示密码"} className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-white/50 transition hover:bg-white/10 hover:text-white/80">{showPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button>
          </span>
          {mode === "register" && <span className="mt-2 block text-[10px] leading-5 text-white/50">至少 12 位，并包含大小写字母、数字或符号中的多类字符。</span>}
        </label>

        <label className="flex items-center gap-2 text-xs text-white/65">
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="h-3.5 w-3.5 accent-violet-500" />
          在这台设备上保持登录 30 天
        </label>

        {error && <p role="alert" className="rounded-xl bg-rose-400/10 p-3 text-xs leading-5 text-rose-200 ring-1 ring-rose-400/20">{error}</p>}
        {message && <p role="status" className="rounded-xl bg-emerald-400/10 p-3 text-xs leading-5 text-emerald-200 ring-1 ring-emerald-400/20">{message}</p>}

        <button disabled={loading} className="primary-button flex w-full items-center justify-center gap-2 disabled:opacity-50">
          {loading && <LoaderCircle size={16} className="animate-spin" />}
          {loading ? "正在提交…" : isLogin ? "登录" : "创建账号"}
        </button>
      </form>

      {qqEnabled && (
        <>
          <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-widest text-white/35">
            <span className="h-px flex-1 bg-white/10" />
            或
            <span className="h-px flex-1 bg-white/10" />
          </div>
          <a
            href={`/api/v1/auth/qq?next=${encodeURIComponent(nextPath)}`}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[.06] py-3 text-sm text-white/90 transition hover:bg-white/[.1] hover:text-white"
          >
            <span className="grid h-5 w-7 place-items-center rounded-md bg-sky-500/90 text-[10px] font-bold text-white">QQ</span>
            使用 QQ 登录
          </a>
        </>
      )}

      <div className="mt-6 space-y-2 text-center text-xs">
        {registrationEnabled ? (
          <p className="text-white/65">
            {isLogin ? "还没有账号？" : "已有账号？"}
            <button type="button" onClick={() => switchMode(isLogin ? "register" : "login")} className="ml-1 font-medium text-violet-300 underline-offset-2 transition hover:text-violet-200 hover:underline">
              {isLogin ? "立即注册" : "去登录"}
            </button>
          </p>
        ) : (
          <p className="text-white/50">本站暂未开放注册，如需账号请联系站点管理员。</p>
        )}
        <p className="text-white/40">忘记密码请联系站点管理员重置 · 普通用户无法进入管理端</p>
      </div>
    </div>
  );
}
