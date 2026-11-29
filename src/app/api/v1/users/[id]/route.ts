import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { invalidateSessionUser, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin, assertStrongPassword } from "@/lib/security";
import { parse, userPatchSchema } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };
const select = { id: true, username: true, email: true, role: true, status: true, avatar: true, bio: true, socialLinks: true, lastLoginAt: true, createdAt: true, updatedAt: true } satisfies Prisma.UserSelect;
async function find(id: string) {
  const user = await prisma.user.findFirst({ where: { id, deletedAt: null } });
  if (!user) throw new ApiError(404, "用户不存在");
  return user;
}
async function assertNotLastAdmin(target: { id: string; role: string; status: string }, input: { role?: string; status?: string }, deleting = false) {
  const losesAdmin = target.role === "admin" && target.status === "active" && (deleting || input.role !== "admin" || input.status !== undefined && input.status !== "active");
  if (losesAdmin && await prisma.user.count({ where: { id: { not: target.id }, role: "admin", status: "active", deletedAt: null } }) === 0) throw new ApiError(400, "必须保留至少一名可用的管理员");
}

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    await requireRole("admin");
    const user = await find((await context.params).id);
    const { passwordHash: _passwordHash, ...safe } = user;
    return ok(safe, { requestId });
  });
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    const id = (await context.params).id;
    const target = await find(id);
    const input = parse(userPatchSchema, await readJson(request));
    if (id === actor.id && (input.role !== undefined && input.role !== "admin" || input.status !== undefined && input.status !== "active")) throw new ApiError(400, "不能停用当前账号或移除自己的管理员权限");
    await assertNotLastAdmin(target, input);
    if (input.password) assertStrongPassword(input.password);
    const user = await prisma.user.update({ where: { id }, data: { ...(input.username !== undefined ? { username: input.username } : {}), ...(input.email !== undefined ? { email: input.email } : {}), ...(input.role !== undefined ? { role: input.role } : {}), ...(input.status !== undefined ? { status: input.status } : {}), ...(input.avatar !== undefined ? { avatar: input.avatar || null } : {}), ...(input.bio !== undefined ? { bio: input.bio } : {}), ...(input.socialLinks !== undefined ? { socialLinks: input.socialLinks } : {}), ...(input.password ? { passwordHash: await bcrypt.hash(input.password, 12) } : {}) }, select });
    await invalidateSessionUser(id);
    await writeAudit({ action: "user.update", targetType: "User", targetId: id, detail: { username: user.username, role: user.role, status: user.status, passwordChanged: Boolean(input.password) }, user: actor, request });
    return ok(user, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const actor = await requireRole("admin");
    const id = (await context.params).id;
    if (id === actor.id) throw new ApiError(400, "不能删除当前登录账号");
    const target = await find(id);
    await assertNotLastAdmin(target, {}, true);
    await prisma.user.update({ where: { id }, data: { deletedAt: new Date(), status: "disabled" } });
    await invalidateSessionUser(id);
    await writeAudit({ action: "user.delete", targetType: "User", targetId: id, detail: { username: target.username, soft: true }, user: actor, request });
    return ok({ id, deleted: true }, { requestId });
  });
}
