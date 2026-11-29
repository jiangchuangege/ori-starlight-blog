export function formatDate(value: Date | string, withTime = false) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "日期待定";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
    timeZone: "Asia/Shanghai",
  }).format(date);
}

export function parseStringArray(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

export function safeUrl(value: string | null | undefined, allowRelative = false) {
  if (!value) return null;
  const trimmed = value.trim();
  if (allowRelative && /^\/(?!\/)/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? trimmed : null;
  } catch {
    return null;
  }
}

export async function ensureApiSuccess(response: Response) {
  const body = await response.json().catch(() => null) as { code?: number; message?: string } | null;
  const code = body?.code;
  const codeSucceeded = code === undefined || code === 0 || (code >= 200 && code < 300);
  if (!response.ok || !codeSucceeded) {
    throw new Error(body?.message || `请求失败（${response.status}），请稍后重试`);
  }
  return body;
}

export function pageNumber(value: string | undefined) {
  const parsed = Number.parseInt(value || "1", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}
