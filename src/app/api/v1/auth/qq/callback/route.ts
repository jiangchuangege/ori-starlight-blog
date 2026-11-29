import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  consumeOAuthState,
  findOrCreateOAuthUser,
  getOAuthConfig,
  qqExchangeCode,
  qqMe,
  qqUserInfo,
  siteOrigin,
} from "@/lib/oauth";
import { createSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/api";
import { enforceRateLimit } from "@/lib/security";

export const runtime = "nodejs";

const COOKIE = "oauth_state";
const LOGIN = "/login";

function redirectLogin(request: NextRequest, error: string) {
  return NextResponse.redirect(new URL(`${LOGIN}?error=${encodeURIComponent(error)}`, request.url));
}

async function clearStateCookie() {
  (await cookies()).set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const qqError = params.get("error");

  // QQ 侧取消/拒绝：error=access_denied
  if (qqError) {
    await clearStateCookie();
    return redirectLogin(request, "oauth_denied");
  }

  const meta = await consumeOAuthState(state);
  await clearStateCookie();
  if (!meta || meta.provider !== "qq") {
    return redirectLogin(request, "oauth_state");
  }

  const config = await getOAuthConfig("qq");
  if (!config) return redirectLogin(request, "oauth_unavailable");

  try {
    await enforceRateLimit(`oauth:qq:ip:${getClientIp(request)}`, 20, 60_000);

    if (!code) return redirectLogin(request, "oauth_failed");
    const redirectUri = `${siteOrigin()}/api/v1/auth/qq/callback`;
    const tokens = await qqExchangeCode(code, redirectUri, config.clientId, config.clientSecret);
    const { openid } = await qqMe(tokens.accessToken);
    const profile = await qqUserInfo(tokens.accessToken, config.clientId, openid);

    const { user, isNew } = await findOrCreateOAuthUser("qq", openid, profile, tokens);

    // 注册需要审核：新账号 pending，不给会话，提示等待审核
    if (user.status !== "active") {
      await writeAudit({
        action: "oauth.login.pending",
        targetType: "user",
        targetId: user.id,
        detail: { provider: "qq", isNew },
        request,
      }).catch(() => {});
      return NextResponse.redirect(new URL(`${LOGIN}?pending=1`, request.url));
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await createSession(user, true);
    await writeAudit({
      action: "oauth.login",
      targetType: "user",
      targetId: user.id,
      user,
      detail: { provider: "qq", isNew },
      request,
    }).catch(() => {});

    const next = meta.next && meta.next.startsWith("/") && !meta.next.startsWith("//") ? meta.next : "/";
    return NextResponse.redirect(new URL(next, request.url));
  } catch (error) {
    console.error("[oauth:qq] callback failed:", error);
    return redirectLogin(request, "oauth_failed");
  }
}
