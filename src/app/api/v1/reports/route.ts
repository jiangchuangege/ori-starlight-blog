import { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { assertCleanText, assertSameOrigin, enforceRateLimit, sanitizePlainText } from "@/lib/security";
import { writeAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth";
import { assertPostReadable } from "@/lib/post-visibility";

const reportSchema = z.object({ targetType: z.enum(["Post", "Comment", "GuestMessage"]), targetId: z.string().min(1).max(100), reason: z.string().trim().min(5).max(2000), reporterEmail: z.string().trim().toLowerCase().email().max(254).nullable().optional() });

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    await enforceRateLimit(`report:${getClientIp(request)}`, 5, 60 * 60_000);
    const input = reportSchema.parse(await readJson(request));
    assertCleanText(input.reason);
    if (input.targetType === "Post") {
      const post = await prisma.post.findFirst({ where: { id: input.targetId, deletedAt: null }, select: { id: true, authorId: true, status: true, deletedAt: true, publishedAt: true, unpublishAt: true, visibility: true } });
      if (!post) throw new ApiError(404, "举报来源不存在");
      await assertPostReadable(post, await getSession());
    } else if (input.targetType === "Comment") {
      const comment = await prisma.comment.findFirst({ where: { id: input.targetId, status: "approved", deletedAt: null }, select: { id: true, post: { select: { id: true, authorId: true, status: true, deletedAt: true, publishedAt: true, unpublishAt: true, visibility: true } } } });
      if (!comment) throw new ApiError(404, "举报来源不存在");
      await assertPostReadable(comment.post, await getSession());
    } else if (!await prisma.guestMessage.findFirst({ where: { id: input.targetId, status: "approved", deletedAt: null }, select: { id: true } })) {
      throw new ApiError(404, "举报来源不存在");
    }
    const report = await prisma.report.create({ data: { targetType: input.targetType, targetId: input.targetId, reason: sanitizePlainText(input.reason, 2000), reporterEmail: input.reporterEmail || null } });
    const admins = await prisma.user.findMany({ where: { role: "admin", status: "active", deletedAt: null }, select: { id: true } });
    if (admins.length) await prisma.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, title: "收到新的内容举报", content: `${input.targetType} ${input.targetId}：${report.reason.slice(0, 160)}`, type: "security" })) });
    await writeAudit({ action: "report.create", targetType: input.targetType, targetId: input.targetId, detail: { reportId: report.id }, request });
    return ok({ id: report.id, status: report.status, message: "举报已提交，管理员处理后会保留审计记录" }, { status: 201, requestId });
  });
}
