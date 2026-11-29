import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { ApiError, getClientIp, handleApi, ok, readJson } from "@/lib/api";
import { createSession, type SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";
import { loginSchema, parse } from "@/lib/validators";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const ip = getClientIp(request);
    await enforceRateLimit(`login:ip:${ip}`, 10, 15 * 60_000);
    const input = parse(loginSchema, await readJson(request));
    await enforceRateLimit(`login:account:${ip}:${input.username.toLowerCase()}`, 5, 15 * 60_000);
    const account = await prisma.user.findFirst({ where: { OR: [{ username: input.username }, { email: input.username.toLowerCase() }], deletedAt: null } });
    const valid = account ? await bcrypt.compare(input.password, account.passwordHash) : await bcrypt.compare(input.password, "$2b$12$CbrzBAKwQP88T4s/Afjf3ea4CstwM7cWG4rVsRgR3BfkMx9O2IaWe");
    if (!account || !valid || account.status !== "active" || !["admin", "editor", "user"].includes(account.role)) {
      await writeAudit({ action: "auth.login.failed", targetType: "User", targetId: account?.id, detail: { username: input.username }, request });
      throw new ApiError(401, "用户名或密码不正确，或账号已停用");
    }
    const user: SessionUser = { id: account.id, username: account.username, email: account.email, role: account.role as SessionUser["role"], status: "active", avatar: account.avatar };
    await prisma.user.update({ where: { id: account.id }, data: { lastLoginAt: new Date() } });
    await createSession(user, input.remember !== false);
    await writeAudit({ action: "auth.login", targetType: "User", targetId: user.id, user, request });
    return ok(user, { requestId });
  });
}
