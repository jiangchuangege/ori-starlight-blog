import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";
import { writeAudit } from "@/lib/audit";
import { z } from "zod";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("admin");
    const id = (await context.params).id;
    const post = await prisma.post.findFirst({ where: { id, deletedAt: { not: null } } });
    if (!post) throw new ApiError(400, "彻底删除前必须先将文章放入回收站");
    const body = await readJson(request).catch(() => ({}));
    const { confirmTitle } = z.object({ confirmTitle: z.string().optional() }).parse(body);
    if (confirmTitle !== post.title) throw new ApiError(400, "请输入完整文章标题以确认彻底删除");
    await prisma.post.delete({ where: { id } });
    await writeAudit({ action: "post.delete.permanent", targetType: "Post", targetId: id, detail: { title: post.title, hard: true }, user, request });
    return ok({ id, deleted: true, permanent: true }, { requestId });
  });
}
