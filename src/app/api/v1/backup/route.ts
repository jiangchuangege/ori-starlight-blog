import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  backupFilename,
  exportBackup,
  importBackup,
  parseBackupModules,
  previewBackup,
  restoreBackup,
  type ConflictStrategy,
} from "@/lib/backup";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { parse } from "@/lib/validators";

export const runtime = "nodejs";

const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
const PREVIEW_TTL_MS = 15 * 60_000;
const restoreSchema = z.object({
  data: z.unknown(),
  mode: z.enum(["merge", "overwrite"]).optional(),
  confirm: z.literal(true).optional(),
  dryRun: z.boolean().optional(),
  conflict: z.enum(["skip", "overwrite"]).default("skip"),
  confirmText: z.string().max(40).optional(),
  previewToken: z.string().max(4096).optional(),
  fileName: z.string().max(255).optional(),
});

type TaskStatus = "running" | "completed" | "failed";

function safeError(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 500) : "未知错误";
}

async function startTask(type: string, detail: Record<string, unknown>) {
  return prisma.taskRun.create({
    data: { type, status: "running", attempts: 1, runAt: new Date(), detail: JSON.stringify(detail) },
    select: { id: true },
  });
}

async function updateTask(id: string, status: TaskStatus, detail: Record<string, unknown>) {
  await prisma.taskRun.update({ where: { id }, data: { status, lockedAt: status === "running" ? new Date() : null, detail: JSON.stringify(detail).slice(0, 30_000) } });
}

function secret(): string {
  return process.env.AUTH_SECRET || "ori-development-secret-change-in-production";
}

function dataDigest(data: unknown): string {
  return createHash("sha256").update(JSON.stringify(data) ?? "undefined").digest("hex");
}

function signPreview(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function createPreviewToken(userId: string, data: unknown, conflict: ConflictStrategy): string {
  const encoded = Buffer.from(JSON.stringify({ userId, conflict, digest: dataDigest(data), expiresAt: Date.now() + PREVIEW_TTL_MS })).toString("base64url");
  return `${encoded}.${signPreview(encoded)}`;
}

function verifyPreviewToken(token: string | undefined, userId: string, data: unknown, conflict: ConflictStrategy) {
  if (!token) throw new ApiError(400, "请先执行导入预览，再进行二次确认");
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) throw new ApiError(400, "导入预览凭证无效，请重新预览");
  const expected = Buffer.from(signPreview(encoded));
  const supplied = Buffer.from(signature, "base64url");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) throw new ApiError(400, "导入预览凭证无效，请重新预览");
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as { userId?: string; conflict?: string; digest?: string; expiresAt?: number };
    if (payload.userId !== userId || payload.conflict !== conflict || payload.digest !== dataDigest(data) || !payload.expiresAt || payload.expiresAt < Date.now()) {
      throw new ApiError(400, "备份内容、冲突策略或登录状态已变化，请重新预览");
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "导入预览凭证无效，请重新预览");
  }
}

function assertJsonRequest(request: NextRequest) {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (contentType !== "application/json") throw new ApiError(415, "备份导入仅支持 application/json 请求");
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BACKUP_BYTES) throw new ApiError(413, "备份请求不能超过 25MB");
}

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    const user = await requireRole("admin");
    const modules = parseBackupModules(request.nextUrl.searchParams.getAll("modules"));
    const filename = backupFilename(modules);
    const task = await startTask("backup.export", { modules: modules || "all", filename });
    try {
      const backup = await exportBackup(modules, async (progress) => {
        await updateTask(task.id, "running", { modules: modules || "all", filename, ...progress });
      });
      const tables = Object.keys(backup).filter((key) => key !== "meta");
      const records = Object.values(backup).reduce((sum, value) => sum + (Array.isArray(value) ? value.length : 0), 0);
      await writeAudit({ action: "backup.export", targetType: "Database", detail: { modules: modules || "all", tables, records, filename, taskId: task.id }, user, request });
      await updateTask(task.id, "completed", { modules: modules || "all", tables, records, filename });
      return ok({ ...backup, meta: { ...backup.meta, taskId: task.id } }, {
        requestId,
        headers: { "Content-Disposition": `attachment; filename="${filename}"`, "X-Backup-Filename": filename },
      });
    } catch (error) {
      await updateTask(task.id, "failed", { modules: modules || "all", filename, error: safeError(error) }).catch(() => undefined);
      await writeAudit({ action: "backup.export.failed", targetType: "Database", detail: { modules: modules || "all", filename, taskId: task.id, error: safeError(error) }, user, request }).catch(() => undefined);
      throw error;
    }
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("admin");
    assertJsonRequest(request);
    const input = parse(restoreSchema, await readJson(request, MAX_BACKUP_BYTES));
    const isPreviewFlow = input.dryRun !== undefined;

    if (!isPreviewFlow) {
      if (!input.confirm) throw new ApiError(400, "请确认已了解恢复操作的影响");
      const mode = input.mode || "merge";
      const task = await startTask("backup.restore", { mode, fileName: input.fileName || null });
      try {
        const result = await restoreBackup(input.data, mode);
        const actorStillExists = await prisma.user.findFirst({ where: { id: user.id, deletedAt: null }, select: { id: true } });
        await writeAudit({ action: "backup.restore", targetType: "Database", detail: { ...result, fileName: input.fileName || null, taskId: task.id }, user: actorStillExists ? user : null, request });
        await updateTask(task.id, "completed", { ...result });
        return ok({ ...result, taskId: task.id }, { requestId });
      } catch (error) {
        await updateTask(task.id, "failed", { mode, error: safeError(error) }).catch(() => undefined);
        await writeAudit({ action: "backup.restore.failed", targetType: "Database", detail: { mode, fileName: input.fileName || null, taskId: task.id, error: safeError(error), rolledBack: true }, user, request }).catch(() => undefined);
        throw error;
      }
    }

    if (input.dryRun) {
      const task = await startTask("backup.import.preview", { conflict: input.conflict, fileName: input.fileName || null });
      try {
        const preview = await previewBackup(input.data, input.conflict);
        const previewToken = createPreviewToken(user.id, input.data, input.conflict);
        await writeAudit({ action: "backup.import.preview", targetType: "Database", detail: { conflict: input.conflict, summary: preview.summary, modules: preview.modules, fileName: input.fileName || null, taskId: task.id }, user, request });
        await updateTask(task.id, "completed", { conflict: input.conflict, summary: preview.summary, modules: preview.modules });
        return ok({ ...preview, previewToken, taskId: task.id }, { requestId });
      } catch (error) {
        await updateTask(task.id, "failed", { conflict: input.conflict, error: safeError(error) }).catch(() => undefined);
        await writeAudit({ action: "backup.import.preview.failed", targetType: "Database", detail: { conflict: input.conflict, fileName: input.fileName || null, taskId: task.id, error: safeError(error) }, user, request }).catch(() => undefined);
        throw error;
      }
    }

    if (input.confirmText !== "RESTORE") throw new ApiError(400, "请输入 RESTORE 完成二次确认");
    verifyPreviewToken(input.previewToken, user.id, input.data, input.conflict);
    const task = await startTask("backup.import", { conflict: input.conflict, fileName: input.fileName || null });
    try {
      const result = await importBackup(input.data, input.conflict);
      await writeAudit({ action: "backup.import", targetType: "Database", detail: { ...result, fileName: input.fileName || null, taskId: task.id }, user, request });
      await updateTask(task.id, "completed", { conflict: input.conflict, summary: result.summary, modules: result.modules, affected: result.affected });
      return ok({ ...result, taskId: task.id }, { requestId });
    } catch (error) {
      await updateTask(task.id, "failed", { conflict: input.conflict, error: safeError(error), rolledBack: true }).catch(() => undefined);
      await writeAudit({ action: "backup.import.failed", targetType: "Database", detail: { conflict: input.conflict, fileName: input.fileName || null, taskId: task.id, error: safeError(error), rolledBack: true }, user, request }).catch(() => undefined);
      throw error;
    }
  });
}
