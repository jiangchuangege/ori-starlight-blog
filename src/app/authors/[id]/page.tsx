import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthor } from "@/server/public-data";
import { PageHero } from "@/components/page-hero";
import { PostCard } from "@/components/post-card";
import { ServerPagination } from "@/components/server-pagination";
import { asset } from "@/components/assets";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await getAuthor(decodeURIComponent((await params).id), 1, 1);
  if (!result) return { title: "作者不存在" };
  const title = `${result.author.username} 的文章`;
  const description = result.author.bio || `阅读 ${result.author.username} 发布的全部文章。`;
  const image = result.author.avatar || "/images/poster.jpg";
  return {
    title,
    description,
    alternates: { canonical: `/authors/${result.author.id}` },
    openGraph: { type: "profile", title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function AuthorPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const result = await getAuthor(decodeURIComponent(id), Math.max(1, Number(query.page) || 1));
  if (!result) notFound();
  const { author, posts, pagination } = result;
  let social: Record<string, string> = {};
  try { const value = JSON.parse(author.socialLinks) as unknown; if (value && typeof value === "object" && !Array.isArray(value)) social = value as Record<string, string>; } catch { /* 忽略无效的旧资料 */ }
  return <main className="section-shell pb-24"><PageHero eyebrow="AUTHOR ARCHIVE" title={author.username} description={author.bio || "这位作者还没有填写简介。"}><div className="mx-auto mt-7 flex max-w-xl flex-col items-center gap-4">{author.avatar && <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-white/15">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={asset(author.avatar)} alt={`${author.username} 头像`} className="h-full w-full object-cover" /></div>}<p className="text-xs text-white/40">共发布 {pagination.total} 篇公开文章</p>{Object.keys(social).length > 0 && <div className="flex flex-wrap justify-center gap-3">{Object.entries(social).filter(([, url]) => /^https?:\/\//.test(url)).map(([name, url]) => <a key={name} href={url} target="_blank" rel="noreferrer" className="ghost-button !px-4 !py-2 text-xs">{name}</a>)}</div>}</div></PageHero>
    {posts.length ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{posts.map((post, index) => <PostCard key={post.id} post={post} index={index} />)}</div> : <div className="glass-panel rounded-3xl p-12 text-center text-sm text-white/45">这位作者暂时没有可见文章。</div>}
    <ServerPagination page={pagination.page} totalPages={pagination.totalPages} basePath={`/authors/${author.id}`} />
  </main>;
}
