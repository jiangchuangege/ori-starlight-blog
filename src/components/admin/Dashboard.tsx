"use client";

import { motion } from "framer-motion";
import { Activity, ArrowRight, CheckCircle2, Clock3, Database, Eye, FileText, Heart, HelpCircle, MessageSquare, Server, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, normalizeList } from "./api";
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "./ui";
import { formatDate } from "./utils";

type Row = Record<string, unknown>;
type Stats = Record<string, unknown>;
const numberValue = (value: unknown): number | undefined => typeof value === "number" ? value : value && typeof value === "object" && typeof (value as Row).total === "number" ? (value as Row).total as number : undefined;
const text = (value: unknown, fallback = "—") => typeof value === "string" || typeof value === "number" ? String(value) : fallback;

export function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState<Stats>({});
  const [health, setHealth] = useState<Stats>({});
  const [posts, setPosts] = useState<Row[]>([]);
  const [comments, setComments] = useState<Row[]>([]);
  const [logs, setLogs] = useState<Row[]>([]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const results = await Promise.allSettled([
      api<Stats>("/stats"), api<Stats>("/health"), api<unknown>("/posts?page=1&pageSize=5&sort=latest"),
      api<unknown>("/comments?page=1&pageSize=5&sort=latest"), api<unknown>("/logs?page=1&pageSize=5"),
    ]);
    if (results[0].status === "fulfilled") setStats(results[0].value.data);
    if (results[1].status === "fulfilled") setHealth(results[1].value.data);
    if (results[2].status === "fulfilled") setPosts(normalizeList(results[2].value.data));
    if (results[3].status === "fulfilled") setComments(normalizeList(results[3].value.data));
    if (results[4].status === "fulfilled") setLogs(normalizeList(results[4].value.data));
    if (results.every((result) => result.status === "rejected")) setError("无法连接管理服务，请检查网络或稍后重试。");
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const cards = [
    { label: "文章总数", value: numberValue(stats.posts) ?? numberValue(stats.postCount), icon: FileText, color: "violet", href: "/admin/posts", hint: `${numberValue(stats.drafts) ?? 0} 篇草稿` },
    { label: "待审评论", value: numberValue(stats.pendingComments) ?? numberValue(stats.commentsPending) ?? numberValue(stats.comments), icon: MessageSquare, color: "amber", href: "/admin/comments?status=pending", hint: "需要你的关注" },
    { label: "累计访问", value: numberValue(stats.views) ?? numberValue(stats.visits) ?? numberValue(stats.totalViews), icon: Eye, color: "sky", href: "/admin/logs", hint: "站点内容浏览" },
    { label: "订阅用户", value: numberValue(stats.subscribers) ?? numberValue(stats.users), icon: Users, color: "emerald", href: "/admin/subscribers", hint: "持续增长的同路人" },
  ];
  const colors: Record<string, string> = { violet: "bg-violet-50 text-violet-600", amber: "bg-amber-50 text-amber-600", sky: "bg-sky-50 text-sky-600", emerald: "bg-emerald-50 text-emerald-600" };
  const healthStatus = text(health.status, Object.keys(health).length ? "online" : "unknown");
  const healthy = ["ok", "healthy", "online", "up", "running"].includes(healthStatus.toLowerCase());

  return (
    <>
      <PageHeader title="早上好，创作者" description="这里是站点的最新动态，愿今天也有新的灵感。" actions={<Link href="/admin/posts/new" className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-violet-700"><FileText className="h-4 w-4" />写新文章</Link>} />
      <Link href="/admin/help" className="mb-6 flex items-center gap-3 rounded-2xl border border-violet-100 bg-gradient-to-r from-violet-50 to-indigo-50 px-5 py-4 transition hover:border-violet-200 hover:shadow-sm">
        <span className="rounded-xl bg-white p-2 text-violet-600 shadow-sm"><HelpCircle className="h-5 w-5" /></span>
        <span className="flex-1"><span className="block text-sm font-semibold text-slate-800">不知道怎么开始？</span><span className="block text-xs text-slate-500">查看写作指南、Markdown 速查、MD 导入与背景视频设置说明。</span></span>
        <ArrowRight className="h-4 w-4 text-violet-500" />
      </Link>
      {error && <div className="mb-6"><ErrorState message={error} retry={load} /></div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card, index) => <motion.div key={card.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}><Link href={card.href}><Card className="group p-5 transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-lg"><div className="flex items-start justify-between"><div><p className="text-sm text-slate-500">{card.label}</p><p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{loading ? <span className="inline-block h-8 w-16 animate-pulse rounded bg-slate-100" /> : (card.value ?? 0).toLocaleString("zh-CN")}</p></div><span className={`rounded-xl p-3 ${colors[card.color]}`}><card.icon className="h-5 w-5" /></span></div><div className="mt-4 flex items-center justify-between text-xs text-slate-400"><span>{card.hint}</span><ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1 group-hover:text-violet-500" /></div></Card></Link></motion.div>)}</div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-semibold text-slate-800">最近文章</h2><p className="mt-0.5 text-xs text-slate-400">最近更新的创作内容</p></div><Link href="/admin/posts" className="text-xs font-medium text-violet-600 hover:text-violet-700">查看全部</Link></div>{loading ? <LoadingState rows={5} /> : posts.length === 0 ? <EmptyState title="还没有文章" description="写下第一篇故事，让站点开始生长。" /> : <div className="divide-y divide-slate-100">{posts.map((post) => <Link key={text(post.id)} href={`/admin/posts/${text(post.id)}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-slate-50"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="truncate text-sm font-medium text-slate-700">{text(post.title, "无标题")}</p>{post.pinned === true && <Badge tone="violet">置顶</Badge>}</div><p className="mt-1 text-xs text-slate-400">{formatDate(post.updatedAt as string)} · {numberValue(post.views) ?? 0} 次阅读</p></div><StatusBadge status={post.status as string} /></Link>)}</div>}</Card>
        <Card className="overflow-hidden"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">系统状态</h2><p className="mt-0.5 text-xs text-slate-400">服务与数据存储运行概况</p></div><div className="space-y-4 p-5"><div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4"><span className={`rounded-full p-2 ${healthy ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"}`}><Activity className="h-5 w-5" /></span><div className="flex-1"><p className="text-sm font-medium text-slate-700">应用服务</p><p className="text-xs text-slate-400">{loading ? "正在检测…" : healthy ? "所有服务运行正常" : "请关注服务状态"}</p></div><Badge tone={healthy ? "green" : "amber"}>{healthy ? "正常" : healthStatus}</Badge></div>{[
          { icon: Database, label: "数据库", value: text((health.database as Row)?.status ?? health.database, healthy ? "已连接" : "未知") },
          { icon: Server, label: "运行环境", value: text(health.environment ?? health.runtime, "Next.js") },
          { icon: Clock3, label: "服务版本", value: text(health.version, "—") },
        ].map((item) => <div key={item.label} className="flex items-center gap-3 px-1"><item.icon className="h-4 w-4 text-slate-400" /><span className="text-sm text-slate-500">{item.label}</span><span className="ml-auto max-w-40 truncate text-xs font-medium text-slate-700">{item.value}</span></div>)}{health.uptime !== undefined && <div className="border-t border-slate-100 pt-3 text-xs text-slate-400">运行时长：{text(health.uptime)}</div>}</div></Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">最新评论</h2><Link href="/admin/comments" className="text-xs font-medium text-violet-600">管理评论</Link></div>{loading ? <LoadingState rows={4} /> : comments.length === 0 ? <EmptyState title="暂无评论" description="新的读者回响会出现在这里。" /> : <div className="divide-y divide-slate-100">{comments.slice(0, 5).map((comment) => <div key={text(comment.id)} className="px-5 py-4"><div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-700">{text(comment.nickname, "访客")}</p><StatusBadge status={comment.status as string} /></div><p className="mt-1.5 line-clamp-2 text-sm leading-6 text-slate-500">{text(comment.content)}</p><p className="mt-2 text-xs text-slate-400">{formatDate(comment.createdAt as string)}</p></div>)}</div>}</Card>
        <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="font-semibold text-slate-800">最近操作</h2><Link href="/admin/logs" className="text-xs font-medium text-violet-600">审计日志</Link></div>{loading ? <LoadingState rows={4} /> : logs.length === 0 ? <EmptyState title="暂无操作记录" /> : <div className="divide-y divide-slate-100">{logs.slice(0, 5).map((log) => <div key={text(log.id)} className="flex items-start gap-3 px-5 py-3.5"><span className="mt-1 rounded-lg bg-violet-50 p-1.5 text-violet-500"><CheckCircle2 className="h-3.5 w-3.5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm text-slate-600"><span className="font-medium text-slate-800">{text((log.user as Row)?.username, "系统")}</span> · {text(log.action)}</p><p className="mt-1 text-xs text-slate-400">{text(log.targetType)} {text(log.targetId, "")} · {formatDate(log.createdAt as string)}</p></div><Heart className="mt-1 h-3.5 w-3.5 text-slate-200" /></div>)}</div>}</Card>
      </div>
    </>
  );
}
