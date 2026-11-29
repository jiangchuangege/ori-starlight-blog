import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin, assertStrongPassword } from "@/lib/security";
import { parse, userSchema } from "@/lib/validators";

const userSelect = { id: true, username: true, email: true, role: true, status: true, avatar: true, bio: true, socialLinks: true, lastLoginAt: true, createdAt: true, updatedAt: true } satisfies Prisma.UserSelect;

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    await requireRole("admin");
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 20);
    const search = (params.get("search") || "").trim().slice(0, 100);
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (params.get("role")) where.role = params.get("role")!;
    if (params.get("status")) where.status = params.get("status")!;
    if (search) where.OR = [{ username: { contains: search } }, { email: { contains: search } }];
    const [items, total] = await Promise.all([prisma.user.findMany({ where, select: userSelect, orderBy: { createdAt: "desc" }, skip, take }), prisma.user.count({ where })]);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total) });
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    const input = parse(userSchema, await readJson(request));
    if (!input.password) throw new ApiError(400, "请设置初始密码");
    assertStrongPassword(input.password);
    const user = await prisma.user.create({ data: { username: input.username, email: input.email, passwordHash: await bcrypt.hash(input.password, 12), role: input.role || "user", status: input.status || "active", avatar: input.avatar || null, bio: input.bio || "", socialLinks: input.socialLinks || "{}" }, select: userSelect });
    await writeAudit({ action: "user.create", targetType: "User", targetId: user.id, detail: { username: user.username, role: user.role }, user: actor, request });
    return ok(user, { status: 201, requestId });
  });
}
