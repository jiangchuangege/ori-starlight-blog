import type { Metadata } from "next";
import Link from "next/link";
import { Camera, Images, Layers3 } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { GalleryGrid, type GalleryPhoto } from "@/components/public-extras/gallery-grid";
import { safeUrl } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "光影相册", description: "翻阅星屿的相册，收藏旅途、生活与幻想中值得记住的光影。", alternates: { canonical: "/gallery" } };

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ album?: string }> }) {
  const { album: selectedSlug } = await searchParams;
  const [albums, photos] = await Promise.all([
    prisma.album.findMany({ include: { _count: { select: { photos: true } } }, orderBy: [{ sort: "asc" }, { createdAt: "desc" }] }),
    prisma.photo.findMany({ where: selectedSlug ? { album: { slug: selectedSlug } } : {}, include: { album: { select: { title: true, slug: true } } }, orderBy: [{ sort: "asc" }, { createdAt: "desc" }] }),
  ]);
  const activeAlbum = albums.find((album) => album.slug === selectedSlug);
  const totalPhotos = albums.reduce((sum, album) => sum + album._count.photos, 0);
  const galleryPhotos: GalleryPhoto[] = photos.flatMap((photo) => {
    const url = safeUrl(photo.url, true);
    if (!url) return [];
    return [{ id: photo.id, url, thumbnail: safeUrl(photo.thumbnail, true) || url, title: photo.title, description: photo.description, createdAt: photo.createdAt.toISOString(), album: photo.album?.title || null }];
  });

  return <>
    <PageHero eyebrow="Fragments of light" title="光影相册" description="时间会模糊记忆，快门却替我们留住了一瞬。按相册翻阅这些平凡而闪亮的片段。"><div className="mt-6 flex flex-wrap gap-4 text-xs text-white/40"><span className="flex items-center gap-1.5"><Layers3 size={14} />{albums.length} 本相册</span><span className="flex items-center gap-1.5"><Camera size={14} />{totalPhotos} 张照片</span></div></PageHero>
    <div className="section-shell space-y-8">
      {albums.length > 0 && <section aria-labelledby="album-filter"><h2 id="album-filter" className="sr-only">按相册筛选</h2><nav className="flex flex-wrap gap-2" aria-label="相册筛选"><Link href="/gallery" className={`ghost-button !px-4 !py-2 !text-xs ${!selectedSlug ? "!border-violet-300/35 !bg-violet-400/15 !text-violet-100" : ""}`} aria-current={!selectedSlug ? "page" : undefined}><Images size={13} />全部照片</Link>{albums.map((album) => <Link key={album.id} href={`/gallery?album=${encodeURIComponent(album.slug)}`} className={`ghost-button !px-4 !py-2 !text-xs ${selectedSlug === album.slug ? "!border-violet-300/35 !bg-violet-400/15 !text-violet-100" : ""}`} aria-current={selectedSlug === album.slug ? "page" : undefined}>{album.title}<span className="text-white/30">{album._count.photos}</span></Link>)}</nav>{activeAlbum && <div className="glass-soft mt-5 flex items-center gap-4 rounded-2xl p-5">{activeAlbum.cover && safeUrl(activeAlbum.cover, true) && <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={safeUrl(activeAlbum.cover, true)!} alt={`${activeAlbum.title}相册封面`} className="hidden h-16 w-16 rounded-xl object-cover sm:block" /></>}<div><p className="eyebrow !mb-1">Now viewing</p><h3 className="font-display text-lg">{activeAlbum.title}</h3><p className="mt-1 text-xs leading-5 text-white/40">{activeAlbum.description || `这本相册收录了 ${activeAlbum._count.photos} 个片段。`}</p></div></div>}</section>}
      {selectedSlug && !activeAlbum ? <EmptyState icon={Images} title="没有找到这本相册" description="相册可能已更名或移除。回到全部照片，继续寻找其他光影。" action={{ href: "/gallery", label: "查看全部照片" }} /> : albums.length === 0 && photos.length === 0 ? <EmptyState icon={Camera} title="第一张照片还在路上" description="相册尚未开始收录作品。等下一次风起时，这里会有新的光影。" action={{ href: "/archive", label: "先读一篇故事" }} /> : <GalleryGrid photos={galleryPhotos} />}
    </div>
  </>;
}
