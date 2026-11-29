import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { musicSchema, parse } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };
async function find(id: string) {
  const music = await prisma.music.findFirst({ where: { id, deletedAt: null } });
  if (!music) throw new ApiError(404, "音乐不存在");
  return music;
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const id = (await context.params).id;
    await find(id);
    const input = parse(musicSchema.partial(), await readJson(request));
    const music = await prisma.music.update({ where: { id }, data: { ...input, cover: input.cover === undefined ? undefined : input.cover || null } });
    await writeAudit({ action: "music.update", targetType: "Music", targetId: id, detail: { name: music.name, enabled: music.enabled }, user, request });
    return ok(music, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const music = await find((await context.params).id);
    await prisma.music.update({ where: { id: music.id }, data: { deletedAt: new Date(), enabled: false } });
    await writeAudit({ action: "music.delete", targetType: "Music", targetId: music.id, detail: { name: music.name, soft: true }, user, request });
    return ok({ id: music.id, deleted: true }, { requestId });
  });
}
