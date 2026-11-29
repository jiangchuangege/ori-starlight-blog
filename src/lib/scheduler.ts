import "server-only";
import { prisma } from "./db";
import { cacheLock, cacheUnlock } from "./cache";

let lastRun = 0;
let running: Promise<void> | null = null;

async function runTasks() {
  const now = new Date();
  const [due, expired] = await Promise.all([
    prisma.post.findMany({ where: { status: "scheduled", deletedAt: null, scheduledAt: { lte: now } }, select: { id: true, title: true, scheduledAt: true, authorId: true }, take: 100 }),
    prisma.post.findMany({ where: { status: "published", deletedAt: null, unpublishAt: { lte: now } }, select: { id: true, title: true, authorId: true }, take: 100 }),
  ]);
  for (const post of due) {
    const result = await prisma.post.updateMany({ where: { id: post.id, status: "scheduled", scheduledAt: { lte: now } }, data: { status: "published", publishedAt: post.scheduledAt || now, reviewStatus: "approved", reviewedAt: now } });
    if (result.count) {
      await prisma.auditLog.create({ data: { action: "post.scheduled.published", targetType: "Post", targetId: post.id, detail: JSON.stringify({ title: post.title, result: "success" }) } });
      await prisma.notification.create({ data: { userId: post.authorId, title: "定时文章已发布", content: `《${post.title}》已按计划发布。`, type: "content" } });
    }
  }
  for (const post of expired) {
    const result = await prisma.post.updateMany({ where: { id: post.id, status: "published", unpublishAt: { lte: now } }, data: { status: "withdrawn" } });
    if (result.count) {
      await prisma.auditLog.create({ data: { action: "post.scheduled.withdrawn", targetType: "Post", targetId: post.id, detail: JSON.stringify({ title: post.title, result: "success" }) } });
      await prisma.notification.create({ data: { userId: post.authorId, title: "文章已定时下线", content: `《${post.title}》已到下线时间，前台现已不可见。`, type: "content" } });
    }
  }
  await prisma.postLock.deleteMany({ where: { expiresAt: { lt: now } } });
  await prisma.taskRun.create({ data: { type: "post-scheduler", status: "completed", detail: JSON.stringify({ published: due.length, withdrawn: expired.length }) } }).catch(() => undefined);
}

const SCHEDULER_LOCK_KEY = "lock:post-scheduler";
const SCHEDULER_LOCK_TTL_SECONDS = 120;

export async function runDuePostTasks(force = false) {
  if (!force && Date.now() - lastRun < 15_000) return;
  if (running) return running;
  lastRun = Date.now();
  running = (async () => {
    // With Redis this prevents duplicate publishing across instances;
    // without Redis (null) we fall back to the in-process guard above.
    const lockToken = await cacheLock(SCHEDULER_LOCK_KEY, SCHEDULER_LOCK_TTL_SECONDS);
    if (lockToken === "") return;
    try {
      await runTasks();
    } catch (error) {
      lastRun = 0;
      await prisma.taskRun.create({ data: { type: "post-scheduler", status: "failed", detail: JSON.stringify({ message: error instanceof Error ? error.message.slice(0, 500) : "unknown" }) } }).catch(() => undefined);
    } finally {
      if (lockToken) await cacheUnlock(SCHEDULER_LOCK_KEY, lockToken);
    }
  })().finally(() => { running = null; });
  return running;
}
