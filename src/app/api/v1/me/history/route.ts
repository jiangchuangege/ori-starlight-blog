import { NextRequest } from "next/server";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";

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
    if (!user) throw new ApiError(401, "请先登录后查看阅读历史");
    const { page, pageSize, skip, take } = getPagination(request.nextUrl.searchParams, 12);
    const where = { userId: user.id, post: readableWhere() };
    const [items, total] = await Promise.all([
      prisma.readingHistory.findMany({
        where,
        include: { post: { select: { id: true, title: true, slug: true, excerpt: true, cover: true, readingTime: true, category: { select: { name: true, slug: true } } } } },
        orderBy: { viewedAt: "desc" },
        skip,
        take,
      }),
      prisma.readingHistory.count({ where }),
    ]);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total), cache: "none" });
  });
}

export async function DELETE(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await getSession();
    if (!user) throw new ApiError(401, "请先登录后再操作");
    const id = request.nextUrl.searchParams.get("id");
    if (id) {
      const entry = await prisma.readingHistory.findUnique({ where: { id }, select: { userId: true } });
      if (!entry || entry.userId !== user.id) throw new ApiError(404, "记录不存在");
      await prisma.readingHistory.delete({ where: { id } });
      return ok({ id, deleted: true }, { requestId, cache: "none" });
    }
    const result = await prisma.readingHistory.deleteMany({ where: { userId: user.id } });
    return ok({ cleared: result.count }, { requestId, cache: "none" });
  });
}
