import type { SessionUser } from "./auth";
import { getClientIp } from "./api";
import { prisma } from "./db";
import { redactLog } from "./security";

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
      detail: detail.slice(0, 30_000),
      ip: options.request ? getClientIp(options.request) : null,
      userAgent: options.request?.headers.get("user-agent")?.slice(0, 500) || null,
    },
  });
}
