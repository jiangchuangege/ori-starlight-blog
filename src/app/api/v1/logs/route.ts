import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getPagination, handleApi, listData, ok, paginationOf } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { redactLog } from "@/lib/security";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    await requireRole("admin");
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 20);
    const where: Prisma.AuditLogWhereInput = {};
    if (params.get("action")) where.action = { contains: params.get("action")!.slice(0, 100) };
    if (params.get("userId")) where.userId = params.get("userId");
    if (params.get("targetType")) where.targetType = params.get("targetType")!;
    const search = (params.get("search") || "").trim().slice(0, 100);
    if (search) where.OR = [{ action: { contains: search } }, { targetType: { contains: search } }, { targetId: { contains: search } }, { detail: { contains: search } }];
    const [rows, total] = await Promise.all([prisma.auditLog.findMany({ where, include: { user: { select: { id: true, username: true, avatar: true } } }, orderBy: { createdAt: "desc" }, skip, take }), prisma.auditLog.count({ where })]);
    const items = rows.map((row) => {
      let detail: unknown = row.detail;
      try { detail = redactLog(JSON.parse(row.detail)); } catch { detail = "[invalid historical detail]"; }
      return { ...row, detail };
    });
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total) });
  });
}
