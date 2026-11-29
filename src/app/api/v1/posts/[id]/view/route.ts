import { NextRequest } from "next/server";
import { ApiError, getClientIp, handleApi, ok } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { assertSameOrigin, rateLimit } from "@/lib/security";

type Context = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const post = await findPost((await context.params).id);
    if (post.status !== "published" || (post.publishedAt && post.publishedAt > new Date()) || (post.unpublishAt && post.unpublishAt <= new Date())) throw new ApiError(404, "文章不存在");
    const accepted = (await rateLimit(`view:${post.id}:${getClientIp(request)}`, 1, 30_000)).allowed;
    const updated = accepted ? await prisma.post.update({ where: { id: post.id }, data: { views: { increment: 1 } }, select: { views: true } }) : { views: post.views };
    const user = await getSession();
    if (user && user.status === "active" && post.visibility !== "private") {
      await prisma.readingHistory.upsert({
        where: { userId_postId: { userId: user.id, postId: post.id } },
        create: { userId: user.id, postId: post.id },
        update: { viewedAt: new Date() },
      }).catch(() => undefined);
    }
    return ok({ views: updated.views, counted: accepted }, { requestId });
  });
}
