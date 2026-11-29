import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertCleanText, assertSameOrigin, sanitizePlainText } from "@/lib/security";
import { commentPatchSchema, parse } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };
async function find(id: string) {
  const comment = await prisma.comment.findFirst({ where: { id, deletedAt: null }, include: { post: { select: { id: true, title: true, slug: true } } } });
  if (!comment) throw new ApiError(404, "评论不存在");
  return comment;
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const id = (await context.params).id;
    await find(id);
    const input = parse(commentPatchSchema, await readJson(request));
    const content = input.content === undefined ? undefined : sanitizePlainText(input.content, 2_000);
    if (content) assertCleanText(content);
    const comment = await prisma.comment.update({ where: { id }, data: { ...(input.status ? { status: input.status } : {}), ...(content !== undefined ? { content } : {}) } });
    await writeAudit({ action: "comment.update", targetType: "Comment", targetId: id, detail: { status: comment.status }, user, request });
    return ok(comment, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const id = (await context.params).id;
    await find(id);
    await prisma.comment.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit({ action: "comment.delete", targetType: "Comment", targetId: id, detail: { soft: true }, user, request });
    return ok({ id, deleted: true }, { requestId });
  });
}
