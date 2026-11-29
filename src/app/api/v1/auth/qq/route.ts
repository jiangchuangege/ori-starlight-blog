import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createOAuthState, appRedirectUrl, getOAuthConfig, qqAuthorizeUrl, siteOrigin } from "@/lib/oauth";

export const runtime = "nodejs";

const COOKIE = "oauth_state";
const LOGIN = "/login";

/** 允许的 next 必须是站内相对路径，防止开放重定向。 */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));

  const config = await getOAuthConfig("qq");
  if (!config) {
    return NextResponse.redirect(appRedirectUrl(`${LOGIN}?error=oauth_unavailable`));
  }

  const state = await createOAuthState({ provider: "qq", next });
  (await cookies()).set(COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const redirectUri = `${siteOrigin()}/api/v1/auth/qq/callback`;
  const url = qqAuthorizeUrl(config.clientId, redirectUri, state);
  return NextResponse.redirect(url);
}
