import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { ApiError, handleApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { redactLog } from "@/lib/security";

export const runtime = "nodejs";

const MAX_EXPORT_ROWS = 10_000;

function safeError(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 500) : "未知错误";
}

function parseBoundary(raw: string | null, label: string, endOfDay = false): Date | undefined {
  if (!raw) return undefined;
  const value = raw.trim().slice(0, 100);
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) throw new ApiError(400, `${label}时间格式无效`);
  return date;
}

function maskIp(value: string | null): string {
  if (!value) return "";
  const ip = value.trim();
  const ipv4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (ipv4) return `${ipv4[1]}.${ipv4[2]}.*.*`;
  if (ip.includes(":")) {
    const segments = ip.split(":").filter(Boolean);
    return `${segments.slice(0, 2).join(":") || "*"}:*:*（已脱敏）`;
  }
  return "[已脱敏]";
}

function maskUserAgent(value: string | null): string {
  if (!value) return "";
  const browserPatterns: Array<[RegExp, string]> = [
    [/Edg\/(\d+)/, "Edge"], [/OPR\/(\d+)/, "Opera"], [/Firefox\/(\d+)/, "Firefox"],
    [/Chrome\/(\d+)/, "Chrome"], [/Version\/(\d+).*Safari/, "Safari"], [/curl\/(\d+)/, "curl"],
  ];
  let browser = "未知客户端";
  for (const [pattern, name] of browserPatterns) {
    const match = value.match(pattern);
    if (match) { browser = `${name} ${match[1]}.x`; break; }
  }
  const os = /Windows/i.test(value) ? "Windows" : /Android/i.test(value) ? "Android" : /iPhone|iPad|iOS/i.test(value) ? "iOS" : /Mac OS X/i.test(value) ? "macOS" : /Linux/i.test(value) ? "Linux" : "未知系统";
  return `${browser}; ${os}; [其余信息已脱敏]`;
}

function csvCell(value: unknown): string {
  let text = typeof value === "object" ? JSON.stringify(value) : String(value ?? "");
  if (/^\s*[=+\-@]/.test(text) || /^[\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function safeDetail(value: string): string {
  try { return JSON.stringify(redactLog(JSON.parse(value))); }
  catch { return "[invalid historical detail]"; }
}

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    const user = await requireRole("admin");
    const params = request.nextUrl.searchParams;
    const start = parseBoundary(params.get("start"), "开始");
    const end = parseBoundary(params.get("end"), "结束", true);
    if (start && end && start > end) throw new ApiError(400, "开始时间不能晚于结束时间");
    const userFilter = (params.get("user") || params.get("userId") || "").trim().slice(0, 100);
    const action = (params.get("action") || "").trim().slice(0, 100);
    const moduleFilter = (params.get("module") || "").trim().slice(0, 100);
    const conditions: Prisma.AuditLogWhereInput[] = [];
    if (start || end) conditions.push({ createdAt: { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) } });
    if (userFilter) conditions.push({ OR: [{ userId: userFilter }, { user: { username: { contains: userFilter } } }] });
    if (action) conditions.push({ action: { contains: action } });
    if (moduleFilter) conditions.push({ OR: [{ targetType: { contains: moduleFilter } }, { action: { startsWith: `${moduleFilter}.` } }] });
    const where: Prisma.AuditLogWhereInput = conditions.length ? { AND: conditions } : {};
    const filters = { start: start?.toISOString() || null, end: end?.toISOString() || null, user: userFilter || null, action: action || null, module: moduleFilter || null };
    const task = await prisma.taskRun.create({ data: { type: "audit.export", status: "running", attempts: 1, runAt: new Date(), detail: JSON.stringify({ filters }) }, select: { id: true } });
    try {
      const [rows, total] = await Promise.all([
        prisma.auditLog.findMany({ where, include: { user: { select: { id: true, username: true } } }, orderBy: { createdAt: "asc" }, take: MAX_EXPORT_ROWS }),
        prisma.auditLog.count({ where }),
      ]);
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `audit-logs-${timestamp}.csv`;
      const header = ["时间", "用户ID", "用户名", "操作", "模块", "目标ID", "IP（已脱敏）", "User Agent（已脱敏）", "详情"];
      const lines = rows.map((row) => [
        row.createdAt.toISOString(), row.userId || "system", row.user?.username || "系统", row.action, row.targetType, row.targetId || "",
        maskIp(row.ip), maskUserAgent(row.userAgent), safeDetail(row.detail),
      ].map(csvCell).join(","));
      const csv = `\ufeff${header.map(csvCell).join(",")}\r\n${lines.join("\r\n")}${lines.length ? "\r\n" : ""}`;
      const truncated = total > rows.length;
      await writeAudit({ action: "audit.export", targetType: "AuditLog", detail: { filters, exported: rows.length, total, truncated, filename, masking: ["ip", "userAgent", "sensitiveDetailKeys"], taskId: task.id }, user, request });
      await prisma.taskRun.update({ where: { id: task.id }, data: { status: "completed", lockedAt: null, detail: JSON.stringify({ filters, exported: rows.length, total, truncated, filename }) } });
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Content-Length": String(Buffer.byteLength(csv, "utf8")),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Export-Filename": filename,
          "X-Export-Count": String(rows.length),
          "X-Export-Total": String(total),
          "X-Export-Truncated": String(truncated),
        },
      });
    } catch (error) {
      await prisma.taskRun.update({ where: { id: task.id }, data: { status: "failed", lockedAt: null, detail: JSON.stringify({ filters, error: safeError(error) }) } }).catch(() => undefined);
      await writeAudit({ action: "audit.export.failed", targetType: "AuditLog", detail: { filters, taskId: task.id, error: safeError(error) }, user, request }).catch(() => undefined);
      throw error;
    }
  });
}
