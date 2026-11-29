import { NextRequest } from "next/server";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

function readableWhere() {
  const now = new Date();
  return {
    deletedAt: null,
    status: "published",
    publishedAt: { lte: now },
    visibility: { in: ["public", "password", "login"] },
    AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }],
  };
}

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    const user = await getSession();
    if (!user) throw new ApiError(401, "请先登录后查看收藏");
    const { page, pageSize, skip, take } = getPagination(request.nextUrl.searchParams, 12);
    const where = { userId: user.id, post: readableWhere() };
    const [items, total] = await Promise.all([
      prisma.favorite.findMany({
        where,
        include: { post: { select: { id: true, title: true, slug: true, excerpt: true, cover: true, readingTime: true, publishedAt: true, visibility: true, category: { select: { name: true, slug: true } } } } },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.favorite.count({ where }),
    ]);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total), cache: "none" });
  });
}
