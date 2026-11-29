import "server-only";
import { prisma } from "./db";

export type MediaReference = { type: string; id: string; title: string; field: string };

export async function findMediaReferences(url: string): Promise<MediaReference[]> {
  if (!url) return [];
  const [posts, music, settings, attachments, photos, albums, projects, library] = await Promise.all([
    prisma.post.findMany({ where: { deletedAt: null, OR: [{ content: { contains: url } }, { cover: url }] }, select: { id: true, title: true, content: true, cover: true }, take: 100 }),
    prisma.music.findMany({ where: { deletedAt: null, OR: [{ src: url }, { cover: url }] }, select: { id: true, name: true, src: true, cover: true }, take: 100 }),
    prisma.setting.findMany({ where: { value: { contains: url } }, select: { key: true }, take: 100 }),
    prisma.attachment.findMany({ where: { url }, select: { id: true, name: true }, take: 100 }),
    prisma.photo.findMany({ where: { OR: [{ url }, { thumbnail: url }] }, select: { id: true, title: true, url: true, thumbnail: true }, take: 100 }),
    prisma.album.findMany({ where: { cover: url }, select: { id: true, title: true }, take: 100 }),
    prisma.project.findMany({ where: { screenshot: url }, select: { id: true, name: true }, take: 100 }),
    prisma.libraryItem.findMany({ where: { cover: url }, select: { id: true, title: true }, take: 100 }),
  ]);
  return [
    ...posts.flatMap((post) => [post.cover === url ? { type: "文章封面", id: post.id, title: post.title, field: "cover" } : null, post.content.includes(url) ? { type: "文章正文", id: post.id, title: post.title, field: "content" } : null].filter(Boolean) as MediaReference[]),
    ...music.flatMap((item) => [item.cover === url ? { type: "音乐封面", id: item.id, title: item.name, field: "cover" } : null, item.src === url ? { type: "音乐文件", id: item.id, title: item.name, field: "src" } : null].filter(Boolean) as MediaReference[]),
    ...settings.map((item) => ({ type: "站点设置", id: item.key, title: item.key, field: "value" })),
    ...attachments.map((item) => ({ type: "文章附件", id: item.id, title: item.name, field: "url" })),
    ...photos.map((item) => ({ type: "照片", id: item.id, title: item.title || item.id, field: item.url === url ? "url" : "thumbnail" })),
    ...albums.map((item) => ({ type: "相册封面", id: item.id, title: item.title, field: "cover" })),
    ...projects.map((item) => ({ type: "项目截图", id: item.id, title: item.name, field: "screenshot" })),
    ...library.map((item) => ({ type: "馆藏封面", id: item.id, title: item.title, field: "cover" })),
  ];
}
