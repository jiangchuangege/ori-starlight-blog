import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { ServerPagination } from "@/components/server-pagination";
import { NotificationList, type PublicNotification } from "@/components/public-extras/notification-list";
import { pageNumber } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "站点通知", description: "查看星屿日志公开发布的系统通知、更新与站点公告。", alternates: { canonical: "/notifications" }, robots: { index: false, follow: true } };
const pageSize = 10;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: rawPage } = await searchParams;
  const where = { userId: null };
  const total = await prisma.notification.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageNumber(rawPage), totalPages);
  const notifications = await prisma.notification.findMany({ where, select: { id: true, title: true, content: true, type: true, createdAt: true }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize });
  const items: PublicNotification[] = notifications.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() }));

  return <><PageHero eyebrow="Signals from the island" title="站点通知" description="这里汇集面向所有访客的系统消息、功能更新与站点公告。私人账户通知不会出现在这里。"><div className="mt-6 flex items-center gap-2 text-xs text-cyan-200/60"><Bell size={14} />共 {total} 条公开通知</div></PageHero><div className="section-shell max-w-4xl"><NotificationList items={items} /><ServerPagination page={page} totalPages={totalPages} basePath="/notifications" /></div></>;
}
