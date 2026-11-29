"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Clock3, Eye, Heart, LockKeyhole, MessageCircle, Pin } from "lucide-react";
import type { PostCardData } from "@/types";
import { asset } from "./assets";

function postTags(post: PostCardData) {
  return (post.tags || []).map((item) => "tag" in item ? item.tag : item);
}

export function PostCard({ post, index = 0, layout = "card" }: { post: PostCardData; index?: number; layout?: "card" | "list" | "masonry" }) {
  const date = new Date(post.publishedAt || post.createdAt || Date.now());
  return <motion.article layout initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: .45, delay: Math.min(index * .06, .25) }} className={`glass-panel card-shine group overflow-hidden rounded-[24px] transition duration-300 hover:-translate-y-1 hover:border-violet-300/25 ${layout === "list" ? "grid sm:grid-cols-[230px_1fr]" : ""}`}>
    <Link href={`/posts/${post.slug}`} className={`relative block overflow-hidden ${layout === "list" ? "min-h-[190px]" : "aspect-[16/9]"}`} tabIndex={-1} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset(post.cover || "/images/poster.jpg")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#10132b]/80 via-transparent to-transparent" />
      {post.pinned && <span className="absolute left-4 top-4 flex items-center gap-1 rounded-full bg-violet-500/85 px-3 py-1 text-[10px] text-white"><Pin size={11} />置顶</span>}
      {post.visibility && post.visibility !== "public" && <span className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-slate-950/70 px-3 py-1 text-[10px] text-amber-100"><LockKeyhole size={11} />{post.visibility === "password" ? "密码访问" : post.visibility === "login" ? "登录可见" : "私密"}</span>}
      <span className="absolute bottom-4 right-4 grid h-8 w-8 translate-y-2 place-items-center rounded-full bg-white/90 text-slate-900 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100"><ArrowUpRight size={16} /></span>
    </Link>
    <div className="flex flex-col p-5 md:p-6">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[10px]">
        {post.category && <Link href={`/categories/${post.category.slug}`} className="rounded-full bg-cyan-300/10 px-2.5 py-1 text-cyan-200 transition hover:bg-cyan-300/20">{post.category.name}</Link>}
        <time dateTime={date.toISOString()} className="opacity-40">{date.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" })}</time>
        <span className="opacity-20">·</span><span className="flex items-center gap-1 opacity-40"><Clock3 size={11} />{post.readingTime || 1} 分钟</span>
      </div>
      <Link href={`/posts/${post.slug}`}><h2 className="font-display text-xl font-semibold leading-8 transition group-hover:text-violet-300">{post.title}</h2></Link>
      <p className={`mt-3 text-xs leading-6 opacity-55 ${layout === "masonry" && index % 3 === 0 ? "line-clamp-5" : "line-clamp-2"}`}>{post.excerpt}</p>
      <div className="mt-4 flex flex-wrap gap-1.5">{postTags(post).slice(0, 3).map((tag) => <Link key={tag.id} href={`/tags/${tag.slug}`} className="text-[10px] text-violet-300/70 hover:text-violet-200">#{tag.name}</Link>)}</div>
      <div className="mt-auto flex items-center gap-4 pt-5 text-[10px] opacity-40"><span className="flex items-center gap-1"><Eye size={12} />{post.views}</span><span className="flex items-center gap-1"><MessageCircle size={12} />{post._count?.comments || 0}</span><span className="flex items-center gap-1"><Heart size={12} />{post.likes}</span></div>
    </div>
  </motion.article>;
}
