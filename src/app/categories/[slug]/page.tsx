import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Folder } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { PostCard } from "@/components/post-card";
import { ServerPagination } from "@/components/server-pagination";
import { getPosts } from "@/server/public-data";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; sort?: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const { slug } = await params; const category = await prisma.category.findUnique({ where: { slug } }); return category ? { title: category.name, description: category.description || `浏览 ${category.name} 分类下的全部文章`, alternates: { canonical: `/categories/${slug}` } } : { title: "分类不存在" }; }
export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const category = await prisma.category.findUnique({ where: { slug }, include: { children: true } });
  if (!category) notFound();
  const page = Math.max(1, Number(query.page) || 1);
  const { items, pagination } = await getPosts({ page, category: slug, sort: query.sort, pageSize: 9 });
  return <><PageHero eyebrow="A path in the forest" title={category.name} description={category.description || `这个分类下共有 ${pagination.total} 篇文章。`}><div className="mt-5 flex items-center gap-2 text-xs text-cyan-200/60"><Folder size={14} />{pagination.total} 篇故事 {category.children.length > 0 && `· ${category.children.length} 个子分类`}</div></PageHero><div className="section-shell"><div className="mb-6 flex justify-end"><form className="flex items-center gap-2 text-xs text-white/45"><span>排序</span><select name="sort" defaultValue={query.sort || "latest"} className="rounded-xl border border-white/10 bg-[#171a35] px-3 py-2"><option value="latest">最新</option><option value="popular">热门</option><option value="oldest">最早</option></select><button className="ghost-button !px-4 !py-2 !text-xs">应用</button></form></div><div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{items.map((post, index) => <PostCard key={post.id} post={JSON.parse(JSON.stringify(post))} index={index} />)}</div>{!items.length && <div className="glass-panel rounded-3xl p-20 text-center text-sm opacity-45">这条小径暂时还没有故事。</div>}<ServerPagination page={page} totalPages={pagination.totalPages} basePath={`/categories/${slug}`} query={query.sort ? { sort: query.sort } : {}} /></div></>;
}
