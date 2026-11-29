"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Bell, Camera, ChevronDown, ChevronRight, DatabaseBackup, ExternalLink, FileText, FolderKanban,
  FolderTree, HelpCircle, History, Image as ImageIcon, Images, LayoutDashboard, LibraryBig, Link2, LogOut, Mail, Menu,
  MessageSquare, Music2, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, ShieldCheck,
  Sparkles, Star, Tags, Users, X, ListOrdered, ArrowUpRight, Flag, ListChecks, CheckCircle2, ShieldAlert, Trash2,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { GlobalSearch } from "./GlobalSearch";
import { api } from "./api";
import { cx } from "./utils";
import { Button, Modal } from "./ui";

export interface SessionUser { id: string; username: string; email: string; role: "admin" | "editor" | string; status: string }
interface NavItem { label: string; href: string; icon: typeof LayoutDashboard; adminOnly?: boolean }
interface NavGroup { label: string; items: NavItem[] }

const groups: NavGroup[] = [
  { label: "概览", items: [{ label: "仪表盘", href: "/admin", icon: LayoutDashboard }] },
  { label: "内容创作", items: [
    { label: "文章管理", href: "/admin/posts", icon: FileText }, { label: "多作者审核", href: "/admin/review", icon: CheckCircle2, adminOnly: true }, { label: "评论管理", href: "/admin/comments", icon: MessageSquare },
    { label: "媒体库", href: "/admin/media", icon: ImageIcon }, { label: "音乐管理", href: "/admin/music", icon: Music2 },
    { label: "标签管理", href: "/admin/tags", icon: Tags }, { label: "分类管理", href: "/admin/categories", icon: FolderTree },
    { label: "系列专题", href: "/admin/series", icon: ListOrdered, adminOnly: true }, { label: "Slug 重定向", href: "/admin/redirects", icon: ArrowUpRight, adminOnly: true },
    { label: "评论安全策略", href: "/admin/comment-policy", icon: ShieldCheck, adminOnly: true },
    { label: "帮助中心", href: "/admin/help", icon: HelpCircle },
  ] },
  { label: "站点内容", items: [
    { label: "友情链接", href: "/admin/friend-links", icon: Link2 }, { label: "留言管理", href: "/admin/messages", icon: Mail },
    { label: "相册管理", href: "/admin/albums", icon: Images }, { label: "照片管理", href: "/admin/photos", icon: Camera },
    { label: "时间线", href: "/admin/timeline", icon: History }, { label: "项目管理", href: "/admin/projects", icon: FolderKanban },
    { label: "馆藏管理", href: "/admin/library", icon: LibraryBig }, { label: "推荐管理", href: "/admin/recommendations", icon: Star },
    { label: "订阅用户", href: "/admin/subscribers", icon: Users, adminOnly: true }, { label: "通知中心", href: "/admin/notifications", icon: Bell, adminOnly: true },
    { label: "举报处理", href: "/admin/reports", icon: Flag, adminOnly: true },
  ] },
  { label: "系统", items: [
    { label: "站点设置", href: "/admin/settings", icon: Settings, adminOnly: true }, { label: "用户权限", href: "/admin/users", icon: ShieldCheck, adminOnly: true },
    { label: "审计日志", href: "/admin/logs", icon: History, adminOnly: true }, { label: "数据备份", href: "/admin/backup", icon: DatabaseBackup, adminOnly: true },
    { label: "回收站", href: "/admin/recycle", icon: Trash2, adminOnly: true },
    { label: "任务与队列", href: "/admin/tasks", icon: ListChecks, adminOnly: true }, { label: "危险操作", href: "/admin/danger", icon: ShieldAlert, adminOnly: true },
  ] },
];

const labels: Record<string, string> = {
  admin: "仪表盘", posts: "文章管理", review: "多作者审核", new: "新建文章", comments: "评论管理", media: "媒体库", music: "音乐管理",
  tags: "标签管理", categories: "分类管理", help: "帮助中心", settings: "站点设置", users: "用户权限", logs: "审计日志", backup: "数据备份",
  "friend-links": "友情链接", messages: "留言管理", albums: "相册管理", photos: "照片管理", timeline: "时间线",
  projects: "项目管理", library: "馆藏管理", recommendations: "推荐管理", subscribers: "订阅用户", notifications: "通知中心",
  series: "系列专题", redirects: "Slug 重定向", reports: "举报处理", tasks: "任务与队列", "comment-policy": "评论安全策略", danger: "危险操作", recycle: "回收站",
};

export function AdminShell({ children, user }: { children: ReactNode; user: SessionUser }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [expired, setExpired] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => { const saved = localStorage.getItem("admin:sidebar-collapsed"); if (saved) setCollapsed(saved === "true"); }, []);
  useEffect(() => { setMobileOpen(false); setQuickOpen(false); setUserOpen(false); }, [pathname]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
    };
    const unauthorized = () => setExpired(true);
    window.addEventListener("keydown", keydown);
    window.addEventListener("admin:unauthorized", unauthorized);
    return () => { window.removeEventListener("keydown", keydown); window.removeEventListener("admin:unauthorized", unauthorized); };
  }, []);
  useEffect(() => {
    const check = async () => {
      try { const response = await api<SessionUser | null>("/auth/me"); if (!response.data) setExpired(true); } catch { /* 401 is handled globally */ }
    };
    const interval = window.setInterval(() => void check(), 5 * 60 * 1000);
    window.addEventListener("focus", check);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", check); };
  }, []);

  const breadcrumbs = useMemo(() => pathname.split("/").filter(Boolean).map((part, index, parts) => ({ label: labels[part] || (index === 2 && parts[1] === "posts" ? "编辑文章" : part), href: `/${parts.slice(0, index + 1).join("/")}`, current: index === parts.length - 1 })), [pathname]);

  function toggleCollapsed() {
    setCollapsed((value) => { localStorage.setItem("admin:sidebar-collapsed", String(!value)); return !value; });
  }
  async function logout() {
    setLoggingOut(true);
    try { await api("/auth/logout", { method: "POST" }); } finally { window.location.replace("/admin/login"); }
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-[#171526] text-slate-300">
      <div className={cx("flex h-16 shrink-0 items-center border-b border-white/5", collapsed ? "justify-center px-3" : "px-5")}>
        <Link href="/admin" className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-950/30"><Sparkles className="h-5 w-5" /></span>{!collapsed && <span className="min-w-0"><span className="block truncate text-sm font-bold tracking-wide text-white">Ori Starlight</span><span className="block text-[10px] uppercase tracking-[0.18em] text-violet-300/60">Admin Console</span></span>}</Link>
      </div>
      <nav className="admin-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-5" aria-label="管理导航">
        {groups.map((group) => <div key={group.label}>{!collapsed && <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{group.label}</p>}<div className="space-y-1">{group.items.filter((item) => !item.adminOnly || user.role === "admin").map((item) => {
          const active = item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return <Link key={item.href} href={item.href} title={collapsed ? item.label : undefined} aria-current={active ? "page" : undefined} className={cx("group flex h-10 items-center rounded-xl text-sm transition", collapsed ? "justify-center px-2" : "gap-3 px-3", active ? "bg-violet-500/15 font-medium text-violet-200 shadow-inner ring-1 ring-violet-400/10" : "text-slate-400 hover:bg-white/5 hover:text-white")}><item.icon className={cx("h-[18px] w-[18px] shrink-0", active ? "text-violet-300" : "text-slate-500 group-hover:text-slate-300")} />{!collapsed && <span className="truncate">{item.label}</span>}{!collapsed && active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-violet-300" />}</Link>;
        })}</div></div>)}
      </nav>
      <div className="shrink-0 border-t border-white/5 p-3"><button onClick={toggleCollapsed} className={cx("hidden h-10 w-full items-center rounded-xl text-sm text-slate-500 transition hover:bg-white/5 hover:text-white lg:flex", collapsed ? "justify-center" : "gap-3 px-3")} aria-label={collapsed ? "展开侧边栏" : "折叠侧边栏"}>{collapsed ? <PanelLeftOpen className="h-5 w-5" /> : <><PanelLeftClose className="h-5 w-5" /><span>收起导航</span></>}</button></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-800">
      <aside className={cx("fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 lg:block", collapsed ? "w-20" : "w-64")}>{sidebar}</aside>
      <AnimatePresence>{mobileOpen && <><motion.div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} /><motion.aside className="fixed inset-y-0 left-0 z-50 w-72 lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: "tween", duration: 0.2 }}>{sidebar}<button onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/10" aria-label="关闭导航"><X className="h-5 w-5" /></button></motion.aside></>}</AnimatePresence>
      <div className={cx("min-h-screen transition-[padding] duration-200", collapsed ? "lg:pl-20" : "lg:pl-64")}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur-xl sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => { setCollapsed(false); setMobileOpen(true); }} aria-label="打开导航"><Menu className="h-5 w-5" /></Button>
          <nav className="hidden min-w-0 items-center gap-1 text-sm md:flex" aria-label="面包屑">{breadcrumbs.map((item, index) => <span key={item.href} className="flex min-w-0 items-center gap-1">{index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />}{item.current ? <span className="truncate font-medium text-slate-700">{item.label}</span> : <Link href={item.href} className="truncate text-slate-400 hover:text-violet-600">{item.label}</Link>}</span>)}</nav>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button onClick={() => setSearchOpen(true)} className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-400 transition hover:border-violet-200 hover:bg-white hover:text-slate-600" aria-label="打开全局搜索"><Search className="h-4 w-4" /><span className="hidden sm:inline">搜索任何内容…</span><kbd className="ml-4 hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-400 lg:inline">⌘ K</kbd></button>
            <div className="relative"><Button size="sm" onClick={() => { setQuickOpen((value) => !value); setUserOpen(false); }} aria-expanded={quickOpen}><Plus className="h-4 w-4" /><span className="hidden sm:inline">快捷新建</span><ChevronDown className="h-3.5 w-3.5" /></Button><AnimatePresence>{quickOpen && <><button className="fixed inset-0 z-10 cursor-default" onClick={() => setQuickOpen(false)} aria-label="关闭快捷新建" /><motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-20 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><Link href="/admin/posts/new" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-violet-50 hover:text-violet-700"><FileText className="h-4 w-4" />新建文章</Link><Link href="/admin/media?upload=1" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-violet-50 hover:text-violet-700"><ImageIcon className="h-4 w-4" />上传媒体</Link><Link href="/admin/music?create=1" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-violet-50 hover:text-violet-700"><Music2 className="h-4 w-4" />添加音乐</Link><Link href="/admin/friend-links?create=1" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-violet-50 hover:text-violet-700"><Link2 className="h-4 w-4" />添加友链</Link></motion.div></>}</AnimatePresence></div>
            <Link href="/" target="_blank" className="hidden h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-violet-600 sm:flex" title="查看站点" aria-label="在新窗口查看站点"><ExternalLink className="h-[18px] w-[18px]" /></Link>
            <div className="relative"><button onClick={() => { setUserOpen((value) => !value); setQuickOpen(false); }} className="flex items-center gap-2 rounded-xl p-1.5 transition hover:bg-slate-100" aria-expanded={userOpen} aria-label="用户菜单"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-100 to-indigo-100 text-xs font-bold text-violet-700">{user.username.slice(0, 1).toUpperCase()}</span><span className="hidden text-left xl:block"><span className="block max-w-24 truncate text-xs font-medium text-slate-700">{user.username}</span><span className="block text-[10px] capitalize text-slate-400">{user.role}</span></span><ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 xl:block" /></button><AnimatePresence>{userOpen && <><button className="fixed inset-0 z-10 cursor-default" onClick={() => setUserOpen(false)} aria-label="关闭用户菜单" /><motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><div className="border-b border-slate-100 px-3 py-2.5"><p className="truncate text-sm font-medium text-slate-800">{user.username}</p><p className="mt-0.5 truncate text-xs text-slate-400">{user.email}</p></div><Link href="/admin/settings" className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"><Settings className="h-4 w-4" />站点设置</Link><button disabled={loggingOut} onClick={() => void logout()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 disabled:opacity-50"><LogOut className="h-4 w-4" />{loggingOut ? "正在退出…" : "退出登录"}</button></motion.div></>}</AnimatePresence></div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
      <GlobalSearch open={searchOpen} onClose={useCallback(() => setSearchOpen(false), [])} />
      <Modal open={expired} onClose={() => undefined} title="登录状态已失效" size="sm"><div className="p-6"><p className="text-sm leading-6 text-slate-600">为了保护站点数据，当前会话已结束。请重新登录后继续操作，未提交的编辑器草稿仍保留在本地。</p><Button className="mt-5 w-full" onClick={() => window.location.replace(`/admin/login?reason=expired&next=${encodeURIComponent(pathname)}`)}>重新登录</Button></div></Modal>
    </div>
  );
}
