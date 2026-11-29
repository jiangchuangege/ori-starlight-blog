import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { ServerPagination } from "@/components/server-pagination";
import { GuestbookExperience, type GuestbookMessage } from "@/components/public-extras/guestbook-experience";
import { pageNumber } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "留言板", description: "在星屿留言板写下问候、故事与回声，与岛主和其他旅人温柔相遇。", alternates: { canonical: "/guestbook" } };

const pageSize = 10;

type FlatMessage = { id: string; parentId: string | null; nickname: string; content: string; createdAt: Date };

function buildTree(items: FlatMessage[]) {
  const map = new Map<string, GuestbookMessage>();
  items.forEach((item) => map.set(item.id, { id: item.id, parentId: item.parentId, nickname: item.nickname, content: item.content, createdAt: item.createdAt.toISOString(), children: [] }));
  const roots: GuestbookMessage[] = [];
  map.forEach((message) => {
    const parent = message.parentId ? map.get(message.parentId) : null;
    if (parent) parent.children.push(message);
    else if (!message.parentId) roots.push(message);
  });
  const sortChildren = (message: GuestbookMessage) => {
    message.children.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    message.children.forEach(sortChildren);
  };
  roots.forEach(sortChildren);
  return roots.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export default async function GuestbookPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: rawPage } = await searchParams;
  const [items, total] = await Promise.all([
    prisma.guestMessage.findMany({ where: { status: "approved", deletedAt: null }, select: { id: true, parentId: true, nickname: true, content: true, createdAt: true }, orderBy: { createdAt: "desc" } }),
    prisma.guestMessage.count({ where: { status: "approved", deletedAt: null, parentId: null } }),
  ]);
  const tree = buildTree(items);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageNumber(rawPage), totalPages);
  const messages = tree.slice((page - 1) * pageSize, page * pageSize);

  return <>
    <PageHero eyebrow="A letter to the island" title="留言板" description="不必是一篇完整的文章，一声问候也足够珍贵。把你的故事留在这里，让微光遇见微光。" />
    <div className="section-shell"><GuestbookExperience messages={messages} total={total} /><ServerPagination page={page} totalPages={totalPages} basePath="/guestbook" /></div>
  </>;
}
