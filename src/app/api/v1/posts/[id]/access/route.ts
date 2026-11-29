import { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { verifyPostPassword } from "@/lib/posts";
import { createPostAccessToken, postAccessCookie } from "@/lib/post-access";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";
import { writeAudit } from "@/lib/audit";

export const runtime = "nodejs";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const { id } = await context.params;
    const ip = getClientIp(request);
    await enforceRateLimit(`post-access:${ip}:${id}`, 8, 15 * 60_000);
    const { password } = z.object({ password: z.string().min(1).max(128) }).parse(await readJson(request));
    const now = new Date();
    const post = await prisma.post.findFirst({ where: { OR: [{ id }, { slug: id }], visibility: "password", status: "published", deletedAt: null, publishedAt: { lte: now }, AND: [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] }] }, select: { id: true, slug: true } });
    if (!post) throw new ApiError(404, "文章不存在或不需要访问密码");
    if (!await verifyPostPassword(post.id, password)) {
      await writeAudit({ action: "post.access.failed", targetType: "Post", targetId: post.id, detail: { result: "password_mismatch" }, request });
      throw new ApiError(403, "访问密码不正确，请重试");
    }
    const response = ok({ unlocked: true, slug: post.slug }, { requestId });
    response.cookies.set(postAccessCookie(post.id), createPostAccessToken(post.id), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 2 });
    await writeAudit({ action: "post.access.granted", targetType: "Post", targetId: post.id, detail: { result: "success" }, request });
    return response;
  });
}
