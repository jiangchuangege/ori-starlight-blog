import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { clearSession, invalidateSessionUser, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin, assertStrongPassword } from "@/lib/security";
import { parse, passwordSchema } from "@/lib/validators";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireUser();
    const input = parse(passwordSchema, await readJson(request));
    assertStrongPassword(input.newPassword);
    const account = await prisma.user.findUnique({ where: { id: user.id } });
    if (!account || !(await bcrypt.compare(input.currentPassword, account.passwordHash))) throw new ApiError(400, "当前密码不正确");
    if (await bcrypt.compare(input.newPassword, account.passwordHash)) throw new ApiError(400, "新密码不能与当前密码相同");
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(input.newPassword, 12) } });
    await invalidateSessionUser(user.id);
    await writeAudit({ action: "auth.password.change", targetType: "User", targetId: user.id, user, request });
    await clearSession();
    return ok({ changed: true, relogin: true }, { requestId });
  });
}

export const PUT = POST;
