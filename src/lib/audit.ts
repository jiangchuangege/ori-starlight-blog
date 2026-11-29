import type { SessionUser } from "./auth";
import { getClientIp } from "./api";
import { prisma } from "./db";
import { redactLog } from "./security";

// MySQL 的 AuditLog.detail 是 VarChar(768)，超长会抛 P2000 并让整个请求 500
// （例如一次保存很多站点设置项时）。按列宽截断，PostgreSQL/SQLite 仍保留较长内容。
const MAX_DETAIL_CHARS = (process.env.DATABASE_URL || "").startsWith("mysql") ? 768 : 30_000;

export async function writeAudit(options: {
  action: string;
  targetType: string;
  targetId?: string | null;
  detail?: unknown;
  user?: SessionUser | null;
  request?: Request;
}) {
  const detail = JSON.stringify(redactLog(options.detail ?? {}));
  return prisma.auditLog.create({
    data: {
      userId: options.user?.id || null,
      action: options.action,
      targetType: options.targetType,
      targetId: options.targetId || null,
      detail: detail.slice(0, MAX_DETAIL_CHARS),
      ip: options.request ? getClientIp(options.request) : null,
      userAgent: options.request?.headers.get("user-agent")?.slice(0, 500) || null,
    },
  });
}
