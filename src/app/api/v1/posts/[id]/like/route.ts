import { NextRequest } from "next/server";
import { ApiError, getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { getSetting } from "@/lib/settings";
import { assertSameOrigin, enforceRateLimit, hashIdentifier } from "@/lib/security";
import { writeAudit } from "@/lib/audit";
import { likeSchema, parse } from "@/lib/validators";
import { getSession } from "@/lib/auth";
import { assertPostReadable } from "@/lib/post-visibility";

type Context = { params: Promise<{ id: string }> };
async function fingerprintFor(request: NextRequest) {
  const body = request.headers.get("content-type")?.includes("application/json") ? await readJson(request) : {};
  const input = parse(likeSchema, body);
  return hashIdentifier(input.fingerprint || `${getClientIp(request)}:${request.headers.get("user-agent") || ""}`);
}

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    if (await getSetting("likesEnabled") !== "true") throw new ApiError(403, "点赞功能已关闭");
    const ip = getClientIp(request);
    await enforceRateLimit(`like:${ip}`, 30, 60_000);
    const post = await findPost((await context.params).id);
    await assertPostReadable(post, await getSession());
    if (!post.allowLikes) throw new ApiError(403, "本文已关闭点赞");
    const fingerprint = await fingerprintFor(request);
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.postLike.findUnique({ where: { postId_fingerprint: { postId: post.id, fingerprint } } });
      if (existing) return { liked: true, likes: (await tx.post.findUniqueOrThrow({ where: { id: post.id } })).likes };
      await tx.postLike.create({ data: { postId: post.id, fingerprint } });
      const updated = await tx.post.update({ where: { id: post.id }, data: { likes: { increment: 1 } }, select: { likes: true } });
      return { liked: true, likes: updated.likes };
    });
    await writeAudit({ action: "post.like", targetType: "Post", targetId: post.id, request });
    return ok(result, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    if (await getSetting("likesEnabled") !== "true") throw new ApiError(403, "点赞功能已关闭");
    const ip = getClientIp(request);
    await enforceRateLimit(`like:${ip}`, 30, 60_000);
    const post = await findPost((await context.params).id);
    await assertPostReadable(post, await getSession());
    if (!post.allowLikes) throw new ApiError(403, "本文已关闭点赞");
    const fingerprint = await fingerprintFor(request);
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.postLike.findUnique({ where: { postId_fingerprint: { postId: post.id, fingerprint } } });
      if (existing) {
        await tx.postLike.delete({ where: { id: existing.id } });
        const updated = await tx.post.update({ where: { id: post.id }, data: { likes: { decrement: 1 } }, select: { likes: true } });
        return { liked: false, likes: Math.max(0, updated.likes) };
      }
      return { liked: false, likes: (await tx.post.findUniqueOrThrow({ where: { id: post.id } })).likes };
    });
    await writeAudit({ action: "post.unlike", targetType: "Post", targetId: post.id, request });
    return ok(result, { requestId });
  });
}
