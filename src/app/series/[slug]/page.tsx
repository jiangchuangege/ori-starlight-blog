import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSeries } from "@/server/public-data";
import { PageHero } from "@/components/page-hero";
import { PostCard } from "@/components/post-card";
import { ServerPagination } from "@/components/server-pagination";
import { asset } from "@/components/assets";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await getSeries(decodeURIComponent((await params).slug), 1, 1);
  if (!result) return { title: "系列不存在" };
  const title = result.series.seoTitle || result.series.title;
  const description = result.series.seoDescription || result.series.description;
  const image = result.series.cover || "/images/poster.jpg";
  return {
    title,
    description,
    alternates: { canonical: `/series/${result.series.slug}` },
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SeriesDetailPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = Math.max(1, Number(query.page) || 1);
  const result = await getSeries(decodeURIComponent(slug), page);
  if (!result) notFound();
  const { series, posts, pagination } = result;
  return <main className="section-shell pb-24"><PageHero eyebrow="SERIES COLLECTION" title={series.title} description={series.description}><div className="mt-5 text-xs text-white/40">共 {pagination.total} 篇 · 按系列顺序阅读</div></PageHero>
    {series.cover && <div className="mb-10 aspect-[21/7] overflow-hidden rounded-[28px] border border-white/10">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={asset(series.cover)} alt={`${series.title} 专题封面`} className="h-full w-full object-cover" /></div>}
    {posts.length ? <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{posts.map((post, index) => <div key={post.id} className="relative"><span className="absolute left-4 top-4 z-10 rounded-full bg-black/50 px-2.5 py-1 text-[10px] text-white backdrop-blur">第 {(page - 1) * pagination.pageSize + index + 1} 篇</span><PostCard post={post} index={index} /></div>)}</div> : <div className="glass-panel rounded-3xl p-12 text-center text-sm text-white/45">这个系列暂时没有可见文章。</div>}
    <ServerPagination page={pagination.page} totalPages={pagination.totalPages} basePath={`/series/${series.slug}`} />
  </main>;
}
