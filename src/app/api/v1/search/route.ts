import { NextRequest } from "next/server";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { postInclude } from "@/lib/posts";
import { getSetting } from "@/lib/settings";
import { cacheGetJson, cacheSetJson } from "@/lib/cache";
import { enforceRateLimit, sanitizePlainText } from "@/lib/security";
import { getClientIp } from "@/lib/api";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    if (await getSetting("searchEnabled") !== "true") throw new ApiError(403, "站内搜索已关闭");
    await enforceRateLimit(`search:${getClientIp(request)}`, 60, 60_000);
    const q = sanitizePlainText(request.nextUrl.searchParams.get("q") || "", 100);
    if (!q) return ok(listData([]), { requestId, pagination: paginationOf(1, 10, 0), cache: "public" });
    const { page, pageSize, skip, take } = getPagination(request.nextUrl.searchParams, 10);
    const user = await getSession();
    const cacheSeconds = Number(await getSetting("searchCacheSeconds")) || 0;
    const cacheKey = `search:v1:${page}:${pageSize}:${q}`;
    if (!user && cacheSeconds > 0) {
      const cached = await cacheGetJson<{ items: unknown[]; total: number }>(cacheKey);
      if (cached) return ok(listData(cached.items), { requestId, pagination: paginationOf(page, pageSize, cached.total), cache: "public" });
    }
    const now = new Date();
    const where = {
      status: "published",
      deletedAt: null,
      publishedAt: { lte: now },
      visibility: user ? { in: ["public", "password", "login"] } : { in: ["public", "password"] },
      AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }],
      OR: [{ title: { contains: q } }, { excerpt: { contains: q } }, { content: { contains: q } }, { tags: { some: { tag: { name: { contains: q } } } } }],
    };
    const [items, total] = await Promise.all([
      prisma.post.findMany({ where, omit: { content: true }, include: postInclude, orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }], skip, take }),
      prisma.post.count({ where }),
    ]);
    await prisma.searchQuery.upsert({ where: { keyword: q }, update: { count: { increment: 1 }, results: total }, create: { keyword: q, results: total } });
    if (!user && cacheSeconds > 0) await cacheSetJson(cacheKey, { items, total }, cacheSeconds);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total), cache: user ? "none" : "public" });
  });
}
