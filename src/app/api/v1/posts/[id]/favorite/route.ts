import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { assertPostReadable } from "@/lib/post-visibility";
import { getSession } from "@/lib/auth";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";
import { writeAudit } from "@/lib/audit";

type Context = { params: Promise<{ id: string }> };

async function contextFor(request: NextRequest, params: Context["params"]) {
  assertSameOrigin(request);
  const user = await getSession();
  if (!user) throw new ApiError(401, "请先登录后再收藏文章");
  if (user.status !== "active") throw new ApiError(403, "账号当前不可用，请先联系管理员");
  const post = await findPost((await params).id);
  await assertPostReadable(post, user);
  return { user, post };
}

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    const { user, post } = await contextFor(request, context.params);
    await enforceRateLimit(`favorite:${user.id}`, 60, 60_000);
    await prisma.favorite.upsert({ where: { userId_postId: { userId: user.id, postId: post.id } }, create: { userId: user.id, postId: post.id }, update: {} });
    const favorites = await prisma.favorite.count({ where: { postId: post.id } });
    await writeAudit({ action: "post.favorite", targetType: "Post", targetId: post.id, user, request });
    return ok({ favorited: true, favorites }, { status: 201, requestId, cache: "none" });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    const { user, post } = await contextFor(request, context.params);
    await enforceRateLimit(`favorite:${user.id}`, 60, 60_000);
    await prisma.favorite.deleteMany({ where: { userId: user.id, postId: post.id } });
    const favorites = await prisma.favorite.count({ where: { postId: post.id } });
    await writeAudit({ action: "post.unfavorite", targetType: "Post", targetId: post.id, user, request });
    return ok({ favorited: false, favorites }, { requestId, cache: "none" });
  });
}
