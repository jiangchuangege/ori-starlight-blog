import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownToLine, ArrowLeft, ArrowRight, CalendarDays, ChevronRight, Clock3, Download, Eye, File, Folder, Home, MessageCircle, UserRound } from "lucide-react";
import { ArticleReader } from "@/components/article-reader";
import { Comments } from "@/components/comments";
import { extractToc } from "@/components/markdown-utils";
import { PostEngagement, PostView } from "@/components/post-engagement";
import { PostAccessGate } from "@/components/post-access-gate";
import { PostCard } from "@/components/post-card";
import { CoverMedia } from "@/components/cover-media";
import { ReadingProgress, TableOfContents } from "@/components/reading-tools";
import { getAdjacentPosts, getPost, getRelatedPosts } from "@/server/public-data";
import { shareImageUrl } from "@/lib/cover-media";
import { getSession } from "@/lib/auth";
import { hasPostAccess } from "@/lib/post-access";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(decodeURIComponent(slug));
  if (!post) return { title: "文章不存在", robots: { index: false, follow: false } };
  const description = (post.seoDescription || post.excerpt).slice(0, 300);
  const shareImage = shareImageUrl(post.cover);
  return {
    title: (post.seoTitle || post.title).slice(0, 100), description,
    keywords: post.tags.map(({ tag }) => tag.name),
    alternates: { canonical: `/posts/${post.slug}`, languages: { [post.language]: `/posts/${post.slug}` } },
    openGraph: { type: "article", title: post.seoTitle || post.title, description, publishedTime: post.publishedAt?.toISOString(), modifiedTime: post.updatedAt.toISOString(), images: [{ url: shareImage, alt: `${post.title} 封面` }], tags: post.tags.map(({ tag }) => tag.name), locale: post.language },
    twitter: { card: "summary_large_image", title: post.seoTitle || post.title, description, images: [shareImage] },
    robots: post.visibility === "public" ? undefined : { index: false, follow: true },
  };
}

const licenses: Record<string, { label: string; url?: string }> = {
  "all-rights-reserved": { label: "保留所有权利，未经许可不得转载" },
  "cc-by": { label: "CC BY 4.0 署名许可", url: "https://creativecommons.org/licenses/by/4.0/deed.zh" },
  "cc-by-sa": { label: "CC BY-SA 4.0 署名-相同方式共享", url: "https://creativecommons.org/licenses/by-sa/4.0/deed.zh" },
  "cc-by-nc": { label: "CC BY-NC 4.0 署名-非商业性使用", url: "https://creativecommons.org/licenses/by-nc/4.0/deed.zh" },
  "cc-by-nc-sa": { label: "CC BY-NC-SA 4.0 署名-非商业-相同方式共享", url: "https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh" },
  cc0: { label: "CC0 公共领域贡献", url: "https://creativecommons.org/publicdomain/zero/1.0/deed.zh" },
};
function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const post = await getPost(decoded);
  if (!post) notFound();
  const user = await getSession();
  const staff = user && user.role !== "user";
  const passwordLocked = !staff && post.visibility === "password" && !await hasPostAccess(post.id);
  const loginLocked = post.visibility === "login" && !user;
  const locked = passwordLocked || loginLocked;
  const [{ previous, next }, related] = await Promise.all([getAdjacentPosts(post.publishedAt, post.id), locked ? Promise.resolve([]) : getRelatedPosts(post)]);
  const favorited = user && user.status === "active" && !locked
    ? Boolean(await prisma.favorite.findUnique({ where: { userId_postId: { userId: user.id, postId: post.id } }, select: { id: true } }))
    : false;
  const toc = locked ? [] : extractToc(post.content);
  const publishDate = post.publishedAt || post.createdAt;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const license = licenses[post.license] || licenses["all-rights-reserved"];
  const shareImage = shareImageUrl(post.cover);
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "Article", headline: post.seoTitle || post.title, description: post.seoDescription || post.excerpt, image: [new URL(shareImage, siteUrl).href], datePublished: publishDate.toISOString(), dateModified: post.updatedAt.toISOString(), inLanguage: post.language, author: { "@type": "Person", name: post.author.username, url: `${siteUrl}/authors/${post.author.id}` }, publisher: { "@type": "Organization", name: "星屿日志", logo: { "@type": "ImageObject", url: `${siteUrl}/images/poster.jpg` } }, mainEntityOfPage: `${siteUrl}/posts/${post.slug}`, wordCount: locked ? undefined : post.content.length, isAccessibleForFree: post.visibility === "public" },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "首页", item: siteUrl }, { "@type": "ListItem", position: 2, name: "文章", item: `${siteUrl}/archive` }, { "@type": "ListItem", position: 3, name: post.title, item: `${siteUrl}/posts/${post.slug}` }] },
  ];
  return <>
    <ReadingProgress />{!locked && <PostView postId={post.id} />}
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <article lang={post.language}>
      <header className="section-shell pb-10 pt-32 md:pt-40">
        <nav className="mb-8 flex flex-wrap items-center gap-2 text-[11px] text-white/35" aria-label="面包屑"><Link href="/" className="flex items-center gap-1 hover:text-white"><Home size={12} />首页</Link><ChevronRight size={11} /><Link href="/archive" className="hover:text-white">文章</Link>{post.series && <><ChevronRight size={11} /><Link href={`/series/${post.series.slug}`} className="hover:text-white">{post.series.title}</Link></>}<ChevronRight size={11} /><span className="max-w-[240px] truncate text-white/60">{post.title}</span></nav>
        <div className="mx-auto max-w-4xl text-center"><div className="mb-5 flex flex-wrap items-center justify-center gap-2">{post.category && <Link href={`/categories/${post.category.slug}`} className="flex items-center gap-1 rounded-full bg-cyan-300/10 px-3 py-1.5 text-[11px] text-cyan-200"><Folder size={11} />{post.category.name}</Link>}{post.visibility !== "public" && <span className="rounded-full bg-amber-300/10 px-3 py-1.5 text-[11px] text-amber-200">{post.visibility === "password" ? "密码访问" : post.visibility === "login" ? "登录可见" : "私密"}</span>}{post.tags.map(({ tag }) => <Link key={tag.id} href={`/tags/${tag.slug}`} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-white/55 hover:text-white">#{tag.name}</Link>)}</div><h1 className="text-shadow font-display text-3xl font-semibold leading-tight text-white md:text-5xl md:leading-[1.35]">{post.title}</h1><p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-white/45">{post.excerpt}</p><div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-white/40"><Link href={`/authors/${post.author.id}`} className="flex items-center gap-1 hover:text-white"><UserRound size={13} />{post.author.username}</Link><time className="flex items-center gap-1" dateTime={publishDate.toISOString()}><CalendarDays size={13} />{publishDate.toLocaleDateString("zh-CN")}</time><span className="flex items-center gap-1"><Clock3 size={13} />约 {post.readingTime} 分钟</span><span className="flex items-center gap-1"><Eye size={13} />{post.views + (locked ? 0 : 1)} 阅读</span>{post.allowComments && <a href="#comments" className="flex items-center gap-1 hover:text-white"><MessageCircle size={13} />{post._count.comments} 评论</a>}</div></div>
      </header>
      <div className="section-shell"><div className="relative mx-auto mb-10 aspect-[21/9] max-w-6xl overflow-hidden rounded-[28px] border border-white/10 shadow-2xl"><CoverMedia src={post.cover || "/images/poster.jpg"} alt={`${post.title} 封面`} className="h-full w-full object-cover" eager fetchPriority="high" /><div className="absolute inset-0 bg-gradient-to-t from-[#0c0f26]/40 to-transparent" /></div>
        {locked ? <PostAccessGate postId={post.id} title={post.title} loginOnly={loginLocked} nextPath={`/posts/${post.slug}`} /> : <>
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_220px]"><div className="min-w-0"><div className="article-paper glass-panel rounded-[28px] p-6 md:p-10 lg:p-12"><ArticleReader content={post.content} galleries={post.galleries} />
            {post.attachments.length > 0 && <section className="mt-10 rounded-2xl border border-white/10 bg-white/[.03] p-5" aria-labelledby="attachments-title"><h2 id="attachments-title" className="flex items-center gap-2 text-base font-semibold"><ArrowDownToLine size={18} />文章附件</h2><ul className="mt-4 space-y-2">{post.attachments.map((attachment) => <li key={attachment.id}><a href={`/api/v1/attachments/${attachment.id}/download`} className="flex items-center gap-3 rounded-xl border border-white/10 p-3 text-sm transition hover:border-violet-300/30 hover:bg-white/5"><File size={18} className="shrink-0 text-violet-300" /><span className="min-w-0 flex-1"><span className="block truncate">{attachment.name}</span><span className="mt-1 block text-[10px] opacity-45">{attachment.mimeType} · {formatBytes(attachment.size)} · {attachment.downloads} 次下载</span></span><Download size={16} /></a></li>)}</ul></section>}
            <footer className="mt-12 border-t border-current/10 pt-6 text-xs opacity-55"><p>{post.copyright === "original" ? `本文系 ${post.author.username} 原创，转载请注明作者与原文链接。` : post.copyright === "reprinted" ? `本文转载自 ${post.author.username} 标注的来源，版权归原作者所有。` : "本文已获得作者授权发布。"}</p><p className="mt-2">许可协议：{license.url ? <a href={license.url} target="_blank" rel="noreferrer" className="text-violet-500 underline">{license.label}</a> : license.label}</p>{post.sourceUrl && <p className="mt-2">原文链接：<a href={post.sourceUrl} target="_blank" rel="noreferrer" className="text-violet-500 underline break-all">{post.sourceUrl}</a></p>}<p className="mt-2">最后更新于 {post.updatedAt.toLocaleString("zh-CN")}</p></footer><PostEngagement postId={post.id} title={post.seoTitle || post.title} initialLikes={post.likes} allowLikes={post.allowLikes} initialFavorited={favorited} />
          </div></div><aside className="max-lg:order-first lg:pt-2"><TableOfContents items={toc} /></aside></div>
        </>}
        <nav className="mx-auto mt-8 grid max-w-6xl gap-4 sm:grid-cols-2" aria-label="相邻文章">{previous ? <Link href={`/posts/${previous.slug}`} className="glass-panel group rounded-2xl p-5"><span className="flex items-center gap-1 text-[10px] opacity-40"><ArrowLeft size={12} />上一篇</span><span className="mt-2 line-clamp-2 text-sm leading-6 transition group-hover:text-violet-300">{previous.title}</span></Link> : <span className="hidden sm:block" />}{next ? <Link href={`/posts/${next.slug}`} className="glass-panel group rounded-2xl p-5 text-right"><span className="flex items-center justify-end gap-1 text-[10px] opacity-40">下一篇<ArrowRight size={12} /></span><span className="mt-2 line-clamp-2 text-sm leading-6 transition group-hover:text-violet-300">{next.title}</span></Link> : <span />}</nav>
        {!locked && related.length > 0 && <section className="mx-auto mt-14 max-w-6xl"><h2 className="font-display text-2xl font-semibold">相关文章推荐</h2><p className="mt-2 text-xs text-white/40">根据分类、标签与阅读热度生成</p><div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-4">{related.map((item, index) => <div key={item.id}><p className="mb-2 text-[10px] text-violet-300/60">{item.reason}</p><PostCard post={item} index={index} /></div>)}</div></section>}
        <div className="mx-auto max-w-4xl">{post.allowComments && !locked ? <Comments postId={post.id} /> : <p className="mt-10 text-center text-xs text-white/35">{locked ? "解锁后可查看和参与评论。" : "本文已关闭评论。"}</p>}</div>
      </div>
    </article>
  </>;
}
