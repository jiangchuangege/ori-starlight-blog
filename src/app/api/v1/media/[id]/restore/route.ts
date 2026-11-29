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
    const media = await prisma.media.findFirst({ where: { id: (await context.params).id, deletedAt: { not: null } } });
    if (!media) throw new ApiError(404, "回收站中不存在此媒体");
    if (user.role === "editor" && media.uploadedById && media.uploadedById !== user.id) throw new ApiError(403, "只能恢复自己上传的媒体");
    const restored = await prisma.media.update({ where: { id: media.id }, data: { deletedAt: null } });
    await writeAudit({ action: "media.restore", targetType: "Media", targetId: media.id, detail: { filename: media.filename }, user, request });
    return ok(restored, { requestId });
  });
}
