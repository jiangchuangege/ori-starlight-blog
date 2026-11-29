import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { ApiError, getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { createSession, type SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSetting } from "@/lib/settings";
import { assertSameOrigin, assertStrongPassword, enforceRateLimit } from "@/lib/security";
import { parse, registerSchema } from "@/lib/validators";
import { writeAudit } from "@/lib/audit";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    if (await getSetting("registrationEnabled") !== "true") throw new ApiError(403, "本站暂未开放注册");
    await enforceRateLimit(`register:${getClientIp(request)}`, 5, 60 * 60_000);
    const input = parse(registerSchema, await readJson(request));
    assertStrongPassword(input.password);
    const approval = await getSetting("registrationApproval") === "true";
    const account = await prisma.user.create({ data: { username: input.username, email: input.email, passwordHash: await bcrypt.hash(input.password, 12), role: "user", status: approval ? "pending" : "active" } });
    await writeAudit({ action: "auth.register", targetType: "User", targetId: account.id, detail: { username: account.username, approvalRequired: approval }, request });
    if (approval) {
      const admins = await prisma.user.findMany({ where: { role: "admin", status: "active", deletedAt: null }, select: { id: true } });
      if (admins.length) await prisma.notification.createMany({ data: admins.map((admin) => ({ userId: admin.id, title: "新用户待审核", content: `用户 ${account.username} 已提交注册，请在用户权限中审核。`, type: "security" })) });
      return ok({ id: account.id, status: account.status, message: "注册已提交，管理员审核后即可登录" }, { status: 201, requestId });
    }
    const user: SessionUser = { id: account.id, username: account.username, email: account.email, role: "user", status: "active", avatar: account.avatar };
    await createSession(user, true);
    return ok({ ...user, message: "注册成功" }, { status: 201, requestId });
  });
}
