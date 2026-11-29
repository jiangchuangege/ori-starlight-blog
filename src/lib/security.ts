import { createHash } from "node:crypto";
import { ApiError } from "./api";
import { cacheIncr, cachePttl } from "./cache";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

// In-process fallback used when Redis is not configured or unreachable.
function memoryRateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (now - lastSweep > 60_000) {
    for (const [entryKey, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(entryKey);
    lastSweep = now;
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    const bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, bucket);
    return { allowed: true, remaining: limit - 1, resetAt: bucket.resetAt };
  }
  current.count += 1;
  return { allowed: current.count <= limit, remaining: Math.max(0, limit - current.count), resetAt: current.resetAt };
}

export async function rateLimit(key: string, limit = 60, windowMs = 60_000) {
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const sharedKey = `rl:${key}`;
  const count = await cacheIncr(sharedKey, windowSeconds);
  if (count !== null) {
    const pttl = await cachePttl(sharedKey);
    const remainingMs = pttl && pttl > 0 ? pttl : windowSeconds * 1000;
    return { allowed: count <= limit, remaining: Math.max(0, limit - count), resetAt: Date.now() + remainingMs };
  }
  return memoryRateLimit(key, limit, windowMs);
}

export async function enforceRateLimit(key: string, limit = 60, windowMs = 60_000) {
  const result = await rateLimit(key, limit, windowMs);
  if (!result.allowed) throw new ApiError(429, "操作过于频繁，请稍后再试", 429, { retryAfter: Math.ceil((result.resetAt - Date.now()) / 1000) });
  return result;
}

function normalizedOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    return url.origin;
  } catch {
    return null;
  }
}

export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  const expected = host ? normalizedOrigin(`${proto}://${host}`) : null;
  const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map(normalizedOrigin).filter(Boolean);
  if (origin) {
    const actual = normalizedOrigin(origin);
    if (!actual || (actual !== expected && !allowed.includes(actual))) throw new ApiError(403, "请求来源不受信任");
  }
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new ApiError(403, "不允许跨站提交");
}

export function sanitizePlainText(value: string, maxLength = 10_000): string {
  return value
    .normalize("NFKC")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, maxLength);
}

const defaultSensitiveWords = ["诈骗链接", "赌博广告", "恶意脚本"];
export function containsSensitiveWord(value: string): boolean {
  const words = (process.env.SENSITIVE_WORDS || defaultSensitiveWords.join(",")).split(",").map((word) => word.trim().toLowerCase()).filter(Boolean);
  const normalized = value.toLowerCase();
  return words.some((word) => normalized.includes(word));
}

export function assertCleanText(value: string) {
  if (containsSensitiveWord(value)) throw new ApiError(422, "内容包含不允许发布的词语");
}

export function passwordStrengthError(password: string): string | null {
  if (password.length < 12 || password.length > 128) return "密码长度需为 12–128 位";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) return "密码需同时包含大小写字母、数字和特殊字符";
  if (/^(.)\1+$/.test(password) || /^(?:123456|password|qwerty|admin)/i.test(password)) return "密码过于常见，请使用更独特的密码";
  return null;
}

export function assertStrongPassword(password: string) {
  const message = passwordStrengthError(password);
  if (message) throw new ApiError(400, message);
}

const sensitiveKey = /password|passwd|secret|token|authorization|cookie|credential|accesskey|privatekey/i;
export function redactLog(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") return value.length > 4_000 ? `${value.slice(0, 4_000)}…` : value;
  if (Array.isArray(value)) return value.slice(0, 100).map((entry) => redactLog(entry, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, sensitiveKey.test(key) ? "[redacted]" : redactLog(entry, depth + 1)]));
  }
  return value;
}

export function hashIdentifier(value: string): string {
  return createHash("sha256").update(`${process.env.AUTH_SECRET || "ori-development-secret"}:${value}`).digest("hex");
}
