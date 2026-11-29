import { revalidatePath } from "next/cache";
import { NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";
import { clearSettingsCache, defaultSettings, settingGroup } from "@/lib/settings";
import { parse } from "@/lib/validators";

export const runtime = "nodejs";

const dangerSchema = z.object({
  action: z.enum(["clearCache", "rebuildSearchIndex", "resetSettings", "cleanLogs", "emptyTrash", "restoreDefaults"]),
  confirmText: z.string().max(20),
  start: z.string().trim().max(100).optional(),
  end: z.string().trim().max(100).optional(),
});
type DangerAction = z.infer<typeof dangerSchema>["action"];
type OperationResult = { affected: number; counts: Record<string, number>; detail?: Record<string, unknown> };

function safeError(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 500) : "未知错误";
}

function parseRange(start?: string, end?: string) {
  if (!start || !end) throw new ApiError(400, "清理日志必须提供开始和结束时间");
  const from = new Date(start);
  const to = new Date(end);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new ApiError(400, "日志清理时间格式无效");
  if (from > to) throw new ApiError(400, "开始时间不能晚于结束时间");
  return { from, to };
}

async function clearApplicationCaches() {
  await clearSettingsCache();
  revalidatePath("/", "layout");
  return { settingsCache: 1, routeCache: 1 };
}

function defaultIsPublic(key: string): boolean {
  return !["analyticsCode", "commentWebhookUrl", "commentWebhookSecret"].includes(key) && !/ClientSecret$/.test(key);
}

async function resetSettingsData(removeCustom: boolean): Promise<OperationResult> {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.setting.findMany({ select: { key: true, isPublic: true } });
    const publicStates = new Map(existing.map((row) => [row.key, row.isPublic]));
    const custom = removeCustom
      ? await tx.setting.deleteMany({ where: { key: { notIn: Object.keys(defaultSettings) } } })
      : { count: 0 };
    for (const [key, value] of Object.entries(defaultSettings)) {
      await tx.setting.upsert({
        where: { key },
        update: { value, group: settingGroup(key), isPublic: publicStates.get(key) ?? defaultIsPublic(key) },
        create: { key, value, group: settingGroup(key), isPublic: defaultIsPublic(key) },
      });
    }
    return { settings: Object.keys(defaultSettings).length, customSettingsRemoved: custom.count };
  }, { timeout: 60_000, maxWait: 15_000 });
  await clearApplicationCaches();
  return { affected: result.settings + result.customSettingsRemoved, counts: result };
}

async function emptyTrash(): Promise<OperationResult> {
  const counts = await prisma.$transaction(async (tx) => {
    const trashedPosts = await tx.post.findMany({ where: { deletedAt: { not: null } }, select: { id: true } });
    const postIds = trashedPosts.map((post) => post.id);
    const [posts, comments, media, music, users] = await Promise.all([
      Promise.resolve(postIds.length),
      tx.comment.count({ where: { OR: [{ deletedAt: { not: null } }, { postId: { in: postIds } }] } }),
      tx.media.count({ where: { deletedAt: { not: null } } }),
      tx.music.count({ where: { deletedAt: { not: null } } }),
      tx.user.count({ where: { deletedAt: { not: null } } }),
    ]);
    await tx.post.deleteMany({ where: { id: { in: postIds } } });
    await tx.comment.deleteMany({ where: { deletedAt: { not: null } } });
    await tx.media.deleteMany({ where: { deletedAt: { not: null } } });
    await tx.music.deleteMany({ where: { deletedAt: { not: null } } });
    await tx.user.deleteMany({ where: { deletedAt: { not: null } } });
    return { posts, comments, media, music, users };
  }, { timeout: 60_000, maxWait: 15_000 });
  return { affected: Object.values(counts).reduce((sum, count) => sum + count, 0), counts, detail: { commentCountIncludesPostCascade: true } };
}

async function executeDangerAction(action: DangerAction, range?: { from: Date; to: Date }): Promise<OperationResult> {
  if (action === "clearCache") {
    const counts = await clearApplicationCaches();
    return { affected: 2, counts };
  }
  if (action === "rebuildSearchIndex") {
    const indexedPosts = await prisma.post.count({ where: { status: "published", deletedAt: null, publishedAt: { lte: new Date() } } });
    revalidatePath("/api/v1/search");
    revalidatePath("/search");
    return { affected: indexedPosts, counts: { indexedPosts, refreshedRoutes: 2 }, detail: { strategy: "database-query-cache-refresh" } };
  }
  if (action === "resetSettings") return resetSettingsData(false);
  if (action === "restoreDefaults") return resetSettingsData(true);
  if (action === "cleanLogs") {
    const result = await prisma.auditLog.deleteMany({ where: { createdAt: { gte: range!.from, lte: range!.to } } });
    return { affected: result.count, counts: { auditLogs: result.count }, detail: { start: range!.from.toISOString(), end: range!.to.toISOString(), endInclusive: true } };
  }
  return emptyTrash();
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("admin");
    const input = parse(dangerSchema, await readJson(request, 32 * 1024));
    if (input.confirmText !== "DANGER") throw new ApiError(400, "每个危险操作都必须输入 DANGER 确认");
    const range = input.action === "cleanLogs" ? parseRange(input.start, input.end) : undefined;
    const task = await prisma.taskRun.create({
      data: { type: `danger.${input.action}`, status: "running", attempts: 1, runAt: new Date(), detail: JSON.stringify({ action: input.action, start: range?.from.toISOString(), end: range?.to.toISOString() }) },
      select: { id: true },
    });
    try {
      const result = await executeDangerAction(input.action, range);
      await writeAudit({ action: `danger.${input.action}`, targetType: "System", targetId: input.action, detail: { ...result, taskId: task.id }, user, request });
      await prisma.taskRun.update({ where: { id: task.id }, data: { status: "completed", lockedAt: null, detail: JSON.stringify({ action: input.action, ...result }) } });
      return ok({ action: input.action, ...result, taskId: task.id, completedAt: new Date().toISOString() }, { requestId });
    } catch (error) {
      await prisma.taskRun.update({ where: { id: task.id }, data: { status: "failed", lockedAt: null, detail: JSON.stringify({ action: input.action, error: safeError(error) }) } }).catch(() => undefined);
      await writeAudit({ action: `danger.${input.action}.failed`, targetType: "System", targetId: input.action, detail: { taskId: task.id, error: safeError(error), start: range?.from.toISOString(), end: range?.to.toISOString() }, user, request }).catch(() => undefined);
      throw error;
    }
  });
}
