import { NextRequest } from "next/server";
import { ApiError, getClientIp, handleApi, ok } from "@/lib/api";
import { prisma } from "@/lib/db";
import { assertSameOrigin, rateLimit } from "@/lib/security";

type Context = { params: Promise<{ id: string }> };
export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const id = (await context.params).id;
    const music = await prisma.music.findFirst({ where: { id, enabled: true, deletedAt: null } });
    if (!music) throw new ApiError(404, "音乐不存在或已停用");
    const counted = (await rateLimit(`play:${id}:${getClientIp(request)}`, 1, 30_000)).allowed;
    const result = counted ? await prisma.music.update({ where: { id }, data: { playCount: { increment: 1 } }, select: { playCount: true } }) : { playCount: music.playCount };
    return ok({ playCount: result.playCount, counted }, { requestId });
  });
}
