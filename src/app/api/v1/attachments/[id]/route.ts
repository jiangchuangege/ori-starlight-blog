import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";
import { writeAudit } from "@/lib/audit";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const attachment = await prisma.attachment.findUnique({ where: { id: (await context.params).id }, include: { post: { select: { id: true, title: true, content: true, authorId: true } } } });
    if (!attachment) throw new ApiError(404, "附件不存在");
    if (user.role === "editor" && attachment.post.authorId !== user.id) throw new ApiError(403, "只能删除自己文章的附件");
    if (attachment.post.content.includes(attachment.url) && request.nextUrl.searchParams.get("force") !== "true") throw new ApiError(409, "正文中仍引用此附件，请先移除引用；确认仍需删除时可使用 force=true");
    await prisma.$transaction([
      prisma.attachment.delete({ where: { id: attachment.id } }),
      prisma.media.updateMany({ where: { url: attachment.url }, data: { deletedAt: new Date() } }),
    ]);
    await writeAudit({ action: "attachment.delete", targetType: "Post", targetId: attachment.postId, detail: { attachmentId: attachment.id, name: attachment.name, forced: request.nextUrl.searchParams.get("force") === "true" }, user, request });
    return ok({ id: attachment.id, deleted: true }, { requestId });
  });
}
