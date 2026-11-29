import { NextRequest } from "next/server";
import { getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assertSameOrigin, enforceRateLimit, hashIdentifier } from "@/lib/security";
import { getSetting } from "@/lib/settings";
import { cacheGetJson, cacheSetJson } from "@/lib/cache";
import { parse, visitSchema } from "@/lib/validators";

type StatsPayload = {
  posts: number; drafts: number; pendingComments: number; comments: number;
  views: number; visits: number; subscribers: number; users: number; media: number; likes: number;
};

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    await requireRole("editor");
    const cacheSeconds = Number(await getSetting("statsCacheSeconds")) || 0;
    const cacheKey = "stats:admin:v1";
    if (cacheSeconds > 0) {
      const cached = await cacheGetJson<StatsPayload>(cacheKey);
      if (cached) return ok(cached, { requestId });
    }
    const [posts, drafts, pendingComments, comments, views, visits, subscribers, users, media, likes] = await Promise.all([
      prisma.post.count({ where: { deletedAt: null } }),
      prisma.post.count({ where: { deletedAt: null, status: "draft" } }),
      prisma.comment.count({ where: { deletedAt: null, status: "pending" } }),
      prisma.comment.count({ where: { deletedAt: null } }),
      prisma.post.aggregate({ where: { deletedAt: null }, _sum: { views: true } }),
      prisma.visitEvent.count(),
      prisma.subscriber.count({ where: { status: "approved" } }),
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.media.count({ where: { deletedAt: null } }),
      prisma.postLike.count(),
    ]);
    const payload: StatsPayload = { posts, drafts, pendingComments, comments, views: views._sum.views || 0, visits, subscribers, users, media, likes };
    if (cacheSeconds > 0) await cacheSetJson(cacheKey, payload, cacheSeconds);
    return ok(payload, { requestId });
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit(`visit:${ip}`, 120, 60_000);
    const input = parse(visitSchema, await readJson(request));
    await prisma.visitEvent.create({ data: { path: input.path, ipHash: hashIdentifier(ip), userAgent: request.headers.get("user-agent")?.slice(0, 500) || null } });
    return ok({ recorded: true }, { status: 201, requestId });
  });
}
