import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";
import { writeAudit } from "@/lib/audit";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const post = await prisma.post.findFirst({ where: { id: (await context.params).id, deletedAt: { not: null } } });
    if (!post) throw new ApiError(404, "回收站中不存在此文章");
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能恢复自己创建的文章");
    const restored = await prisma.post.update({ where: { id: post.id }, data: { deletedAt: null, status: "draft", reviewStatus: "draft", scheduledAt: null, unpublishAt: null } });
    await writeAudit({ action: "post.restore", targetType: "Post", targetId: post.id, detail: { title: post.title, status: "draft" }, user, request });
    return ok({ id: restored.id, status: restored.status }, { requestId });
  });
}
