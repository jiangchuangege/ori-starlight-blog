import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const lifetimeSeconds = 60 * 60 * 2;
export const postAccessCookie = (postId: string) => `ori_post_access_${postId}`;

function secret() {
  return process.env.AUTH_SECRET || "ori-development-secret-change-in-production";
}
function signature(postId: string, expires: number) {
  return createHmac("sha256", secret()).update(`${postId}.${expires}`).digest("base64url");
}
export function createPostAccessToken(postId: string) {
  const expires = Math.floor(Date.now() / 1000) + lifetimeSeconds;
  return `${expires}.${signature(postId, expires)}`;
}
export function validPostAccessToken(postId: string, token?: string) {
  if (!token) return false;
  const [rawExpires, supplied] = token.split(".");
  const expires = Number(rawExpires);
  if (!Number.isInteger(expires) || expires < Math.floor(Date.now() / 1000) || !supplied) return false;
  const expected = signature(postId, expires);
  const left = Buffer.from(expected);
  const right = Buffer.from(supplied);
  return left.length === right.length && timingSafeEqual(left, right);
}
export async function hasPostAccess(postId: string) {
  const jar = await cookies();
  return validPostAccessToken(postId, jar.get(postAccessCookie(postId))?.value);
}
