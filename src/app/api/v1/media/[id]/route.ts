import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { mediaPatchSchema, parse } from "@/lib/validators";
import { findMediaReferences } from "@/lib/media-references";

type Context = { params: Promise<{ id: string }> };
async function find(id: string) {
  const media = await prisma.media.findFirst({ where: { id, deletedAt: null } });
  if (!media) throw new ApiError(404, "媒体文件不存在");
  return media;
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const id = (await context.params).id;
    const existing = await find(id);
    if (user.role === "editor" && existing.uploadedById && existing.uploadedById !== user.id) throw new ApiError(403, "只能修改自己上传的媒体");
    const input = parse(mediaPatchSchema, await readJson(request));
    const media = await prisma.media.update({ where: { id }, data: { ...(input.originalName !== undefined ? { originalName: input.originalName } : {}), ...(input.thumbnail !== undefined ? { thumbnail: input.thumbnail || null } : {}), ...(input.groupName !== undefined ? { groupName: input.groupName } : {}) } });
    await writeAudit({ action: "media.update", targetType: "Media", targetId: id, detail: input, user, request });
    return ok(media, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const media = await find((await context.params).id);
    if (user.role === "editor" && media.uploadedById && media.uploadedById !== user.id) throw new ApiError(403, "只能删除自己上传的媒体");
    const references = await findMediaReferences(media.url);
    if (references.length && request.nextUrl.searchParams.get("force") !== "true") throw new ApiError(409, "文件仍被内容引用，请先解除引用或确认强制移入回收站", 409, references);
    await prisma.media.update({ where: { id: media.id }, data: { deletedAt: new Date() } });
    await writeAudit({ action: "media.delete", targetType: "Media", targetId: media.id, detail: { filename: media.filename, soft: true }, user, request });
    return ok({ id: media.id, deleted: true }, { requestId });
  });
}
