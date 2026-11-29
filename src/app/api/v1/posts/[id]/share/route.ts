import { NextRequest } from "next/server";
import { z } from "zod";
import { getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";
import { assertPostReadable } from "@/lib/post-visibility";
import { getSession } from "@/lib/auth";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";

const shareSchema = z.object({ channel: z.enum(["copy", "system", "wechat", "weibo", "twitter", "qzone", "download", "other"]) });
type Context = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    await enforceRateLimit(`share:${getClientIp(request)}`, 60, 60_000);
    const post = await findPost((await context.params).id);
    await assertPostReadable(post, await getSession());
    const { channel } = shareSchema.parse(await readJson(request));
    await prisma.shareEvent.create({ data: { postId: post.id, channel } });
    return ok({ recorded: true, channel }, { status: 201, requestId, cache: "none" });
  });
}
