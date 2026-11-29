import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { bulkSchema, parse } from "@/lib/validators";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const input = parse(bulkSchema, await readJson(request));
    const action = input.action || input.status;
    if (!action || !["approve", "reject", "spam", "delete", "approved", "rejected"].includes(action)) throw new ApiError(400, "不支持的评论批量操作");
    const data = action === "delete" ? { deletedAt: new Date() } : { status: action === "approve" ? "approved" : action === "reject" ? "rejected" : action };
    const result = await prisma.comment.updateMany({ where: { id: { in: input.ids }, deletedAt: null }, data });
    await writeAudit({ action: `comment.bulk.${action}`, targetType: "Comment", detail: { ids: input.ids, affected: result.count }, user, request });
    return ok({ affected: result.count }, { requestId });
  });
}
