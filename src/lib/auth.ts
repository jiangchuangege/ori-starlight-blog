import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { ApiError } from "./api";
import { prisma } from "./db";
import { cacheDel, cacheGetJson, cacheSetJson } from "./cache";

export const SESSION_COOKIE = "ori_session";
export type UserRole = "admin" | "editor" | "user";
export type SessionUser = {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  status: "active" | "disabled" | "pending";
  avatar: string | null;
};

function secretKey(): Uint8Array {
  const fallback = "ori-development-secret-change-in-production";
  const secret = process.env.AUTH_SECRET || fallback;
  if (process.env.NODE_ENV === "production" && (secret === fallback || secret.length < 32)) {
    throw new Error("AUTH_SECRET must be configured with at least 32 characters in production");
  }
  return new TextEncoder().encode(secret);
}

export async function createSession(user: SessionUser, remember = true): Promise<string> {
  const maxAge = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 24;
  const token = await new SignJWT({ username: user.username, role: user.role, status: user.status })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setIssuer("ori-starlight")
    .setAudience("ori-starlight-admin")
    .setExpirationTime(remember ? "30d" : "1d")
    .sign(secretKey());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
  return token;
}

export async function clearSession() {
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

const SESSION_USER_TTL_SECONDS = 20;
const sessionUserKey = (id: string) => `session-user:${id}`;

export async function invalidateSessionUser(id: string) {
  await cacheDel(sessionUserKey(id));
}

export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: "ori-starlight", audience: "ori-starlight-admin" });
    if (!payload.sub) return null;
    const cached = await cacheGetJson<SessionUser>(sessionUserKey(payload.sub));
    if (cached) return cached;
    const user = await prisma.user.findFirst({
      where: { id: payload.sub, status: "active", deletedAt: null },
      select: { id: true, username: true, email: true, role: true, status: true, avatar: true },
    });
    if (!user || !["admin", "editor", "user"].includes(user.role) || user.status !== "active") return null;
    const sessionUser = user as SessionUser;
    await cacheSetJson(sessionUserKey(sessionUser.id), sessionUser, SESSION_USER_TTL_SECONDS);
    return sessionUser;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("AUTH_SECRET")) throw error;
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) throw new ApiError(401, "请先登录或重新登录");
  return user;
}

export async function requireRole(role: UserRole | UserRole[]): Promise<SessionUser> {
  const user = await requireUser();
  const roles = Array.isArray(role) ? role : [role];
  const allowed = roles.includes(user.role) || (user.role === "admin" && roles.includes("editor"));
  if (!allowed) throw new ApiError(403, "当前账号没有执行此操作的权限");
  return user;
}
