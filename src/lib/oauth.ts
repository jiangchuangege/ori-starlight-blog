import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { cacheDel, cacheGet, cacheSet } from "./cache";
import { getSetting } from "./settings";
import { writeAudit } from "./audit";
import type { SessionUser } from "./auth";

export const OAUTH_PROVIDERS = ["qq"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

const QQ_GRAPH = "https://graph.qq.com";
const STATE_TTL = 600; // 10 分钟，与预签名上传一致
const USERNAME_MAX = 32;

const stateKey = (state: string) => `oauth:state:${state}`;

export function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
}

/**
 * 把站内相对路径拼成公网绝对 URL。
 * Route Handler 里 request.url 是函数运行时的内部地址（0.0.0.0:8000），
 * 直接 new URL(path, request.url) 会把 Location 写成内部地址导致浏览器打不开，
 * 所以站内跳转一律用公网 origin 拼接。
 */
export function appRedirectUrl(path: string): string {
  return new URL(path, siteOrigin() || "http://localhost:3000").toString();
}

/** 读取某供应商的 OAuth 配置；未启用或缺少密钥时返回 null。 */
export async function getOAuthConfig(provider: OAuthProvider) {
  const enabled = (await getSetting(`${provider}OAuthEnabled`)) === "true";
  const clientId = await getSetting(`${provider}ClientId`);
  const clientSecret = await getSetting(`${provider}ClientSecret`);
  if (!enabled || !clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

/* ------------------------------------------------------------------ */
/* state（防 CSRF + 携带 next 跳转）                                   */
/* ------------------------------------------------------------------ */

export async function createOAuthState(meta: { provider: string; next?: string | null }) {
  const state = randomBytes(24).toString("hex");
  await cacheSet(stateKey(state), JSON.stringify(meta), STATE_TTL);
  return state;
}

export async function consumeOAuthState(
  state: string | null,
): Promise<{ provider: string; next?: string } | null> {
  if (!state) return null;
  const raw = await cacheGet(stateKey(state));
  await cacheDel(stateKey(state)); // 一次性消费
  if (!raw) return null;
  try {
    return JSON.parse(raw) as { provider: string; next?: string };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* QQ Connect（https://connect.qq.com）                                */
/* ------------------------------------------------------------------ */

export function qqAuthorizeUrl(clientId: string, redirectUri: string, state: string) {
  const u = new URL(`${QQ_GRAPH}/oauth2.0/authorize`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("scope", "get_user_info");
  return u.toString();
}

/**
 * QQ token 接口成功时返回 urlencoded 字符串（不是 JSON）：
 *   access_token=xxx&expires_in=xxx&refresh_token=xxx
 * 失败时返回 JSONP：callback( {"error":100001,"error_description":"..."} );
 */
export async function qqExchangeCode(
  code: string,
  redirectUri: string,
  clientId: string,
  clientSecret: string,
) {
  const u = new URL(`${QQ_GRAPH}/oauth2.0/token`);
  u.searchParams.set("grant_type", "authorization_code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("client_secret", clientSecret);
  u.searchParams.set("code", code);
  u.searchParams.set("redirect_uri", redirectUri);
  const res = await fetch(u.toString());
  const text = await res.text();

  if (text.startsWith("callback")) {
    const m = text.match(/callback\((.*)\)\s*;?\s*$/s);
    if (m) {
      try {
        const e = JSON.parse(m[1]) as { error?: number; error_description?: string };
        throw new Error(`QQ 授权失败：${e.error_description || `错误码 ${e.error}`}`);
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("QQ 授权失败")) throw err;
      }
    }
    throw new Error("QQ 授权失败：返回格式异常");
  }

  const params = new URLSearchParams(text);
  const accessToken = params.get("access_token");
  if (!accessToken) throw new Error("QQ 授权失败：未返回 access_token");
  const expiresIn = Number(params.get("expires_in")) || 0;
  return {
    accessToken,
    refreshToken: params.get("refresh_token") || undefined,
    expiresAt: expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : null,
  };
}

/** fmt=json 让 QQ 直接返回纯 JSON，而不是 callback(...) 包裹。 */
export async function qqMe(accessToken: string): Promise<{ openid: string; clientId: string }> {
  const res = await fetch(`${QQ_GRAPH}/oauth2.0/me?access_token=${encodeURIComponent(accessToken)}&fmt=json`);
  const json = (await res.json()) as { openid?: string; client_id?: string };
  if (!json.openid) throw new Error("QQ 授权失败：未返回 openid");
  return { openid: json.openid, clientId: json.client_id || "" };
}

export async function qqUserInfo(accessToken: string, clientId: string, openid: string) {
  const u = new URL(`${QQ_GRAPH}/user/get_user_info`);
  u.searchParams.set("access_token", accessToken);
  u.searchParams.set("oauth_consumer_key", clientId);
  u.searchParams.set("openid", openid);
  const res = await fetch(u.toString());
  const json = (await res.json()) as {
    ret?: number;
    msg?: string;
    nickname?: string;
    figureurl_qq_2?: string;
    figureurl_qq_1?: string;
  };
  if (json.ret !== 0) throw new Error(`QQ 取用户信息失败：${json.msg || `ret=${json.ret}`}`);
  return {
    nickname: String(json.nickname || ""),
    avatar: String(json.figureurl_qq_2 || json.figureurl_qq_1 || ""),
  };
}

/* ------------------------------------------------------------------ */
/* 建/取用户并绑定                                                     */
/* ------------------------------------------------------------------ */

export type OAuthProfile = { nickname: string; avatar: string };

export async function findOrCreateOAuthUser(
  provider: OAuthProvider,
  providerAccountId: string,
  profile: OAuthProfile,
  tokens: { accessToken?: string; refreshToken?: string; expiresAt?: Date | null } = {},
): Promise<{ user: SessionUser; isNew: boolean }> {
  const compound = { provider, providerAccountId };

  const existing = await prisma.oAuthAccount.findUnique({
    where: { provider_providerAccountId: compound },
    include: { user: true },
  });

  if (existing) {
    // 已绑定：刷新缓存的资料与 token，不改变用户状态/角色
    await prisma.oAuthAccount.update({
      where: { id: existing.id },
      data: {
        profile: JSON.stringify(profile),
        accessToken: tokens.accessToken ?? undefined,
        refreshToken: tokens.refreshToken ?? undefined,
        expiresAt: tokens.expiresAt ?? undefined,
      },
    });
    return { user: toSessionUser(existing.user), isNew: false };
  }

  // 首次登录：尊重「开放注册」与「注册需要审核」
  const openReg = (await getSetting("registrationEnabled")) !== "false";
  if (!openReg) {
    throw new Error("站点已关闭注册，无法使用第三方登录创建新账号");
  }
  const requireApproval = (await getSetting("registrationApproval")) === "true";
  const status: "active" | "pending" = requireApproval ? "pending" : "active";

  const username = await uniqueUsername(provider, providerAccountId, profile.nickname);
  const email = `${provider}_${providerAccountId}@oauth.local`;
  const passwordHash = await bcrypt.hash(randomBytes(24).toString("hex"), 12);

  const created = await prisma.user.create({
    data: {
      username,
      email,
      avatar: profile.avatar || null,
      passwordHash,
      role: "user",
      status,
      oauthAccounts: {
        create: {
          provider,
          providerAccountId,
          profile: JSON.stringify(profile),
          accessToken: tokens.accessToken ?? undefined,
          refreshToken: tokens.refreshToken ?? undefined,
          expiresAt: tokens.expiresAt ?? undefined,
        },
      },
    },
  });

  const user = toSessionUser(created);
  await writeAudit({
    action: "oauth.register",
    targetType: "user",
    targetId: user.id,
    detail: { provider, providerAccountId, nickname: profile.nickname, requireApproval },
  }).catch(() => {});

  return { user, isNew: true };
}

/* ------------------------------------------------------------------ */
/* helpers                                                            */
/* ------------------------------------------------------------------ */

function toSessionUser(u: {
  id: string;
  username: string;
  email: string;
  role: string;
  status: string;
  avatar: string | null;
}): SessionUser {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    role: u.role as SessionUser["role"],
    status: u.status as SessionUser["status"],
    avatar: u.avatar,
  };
}

/** 生成不与现有用户冲突、且不超过 32 字符的用户名。 */
async function uniqueUsername(provider: string, id: string, nickname: string): Promise<string> {
  const cleaned = (nickname || provider)
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, 24);
  const base = cleaned || provider;
  let candidate = `${base}_${id.slice(-6)}`.slice(0, USERNAME_MAX);
  let n = 1;
  // 几乎不会碰撞，最多尝试若干次
  for (let i = 0; i < 20; i++) {
    const exists = await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } });
    if (!exists) return candidate;
    const suffix = String(n++);
    candidate = `${base.slice(0, USERNAME_MAX - suffix.length - 1)}_${suffix}`;
  }
  // 兜底：用 provider + id 截断
  return `${provider}_${id}`.slice(0, USERNAME_MAX);
}
