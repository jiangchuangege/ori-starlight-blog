import { PrismaClient } from "@prisma/client";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const tables = [
  "users", "categories", "tags", "posts", "postVersions", "postTags", "comments", "postLikes", "media", "music", "settings",
  "friendLinks", "guestMessages", "albums", "photos", "timelineEvents", "projects", "libraryItems", "recommendations", "subscribers", "notifications", "searchQueries", "visitEvents", "auditLogs",
];
const delegates = {
  users: "user", categories: "category", tags: "tag", posts: "post", postVersions: "postVersion", postTags: "postTag",
  comments: "comment", postLikes: "postLike", media: "media", music: "music", settings: "setting", friendLinks: "friendLink",
  guestMessages: "guestMessage", albums: "album", photos: "photo", timelineEvents: "timelineEvent", projects: "project",
  libraryItems: "libraryItem", recommendations: "recommendation", subscribers: "subscriber", notifications: "notification",
  searchQueries: "searchQuery", visitEvents: "visitEvent", auditLogs: "auditLog",
};
const selfParentTables = new Set(["categories", "comments", "guestMessages"]);
const filename = process.argv.find((value, index) => index > 1 && !value.startsWith("--"));
const validateOnly = process.argv.includes("--validate");
const apply = process.argv.includes("--apply");
const mode = process.argv.includes("--overwrite") ? "overwrite" : "merge";
if (!filename || (!validateOnly && !apply) || (validateOnly && apply)) {
  console.error("用法：node scripts/restore.mjs <backup.json> --validate | --apply [--overwrite]");
  process.exit(2);
}
const source = path.resolve(filename);
const raw = await readFile(source, "utf8");
if (Buffer.byteLength(raw, "utf8") > 100 * 1024 * 1024) throw new Error("备份文件超过 100MB 安全上限");
const snapshot = JSON.parse(raw);
if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) throw new Error("备份根节点必须是对象");
if (snapshot.meta && (snapshot.meta.format !== "ori-starlight-backup" || snapshot.meta.version !== 1)) throw new Error("备份格式或版本不受支持");
let total = 0;
for (const [key, rows] of Object.entries(snapshot)) {
  if (key === "meta") continue;
  if (!tables.includes(key)) throw new Error(`未知数据表：${key}`);
  if (!Array.isArray(rows)) throw new Error(`${key} 必须是数组`);
  total += rows.length;
  if (total > 100000) throw new Error("记录总数超过单次恢复上限");
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`${key} 包含无效记录`);
    if (key !== "postTags" && typeof row.id !== "string") throw new Error(`${key} 的记录缺少有效 ID`);
  }
}
console.log(`格式校验通过：${total} 条记录，模式 ${mode}`);
if (validateOnly) process.exit(0);
const prisma = new PrismaClient();
try {
  const safetyEntries = [];
  for (const table of tables) safetyEntries.push([table, await prisma[delegates[table]].findMany()]);
  const backupDirectory = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), "backups"));
  const safetyPath = path.join(backupDirectory, `before-restore-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await mkdir(path.dirname(safetyPath), { recursive: true });
  await writeFile(safetyPath, `${JSON.stringify({ meta: { format: "ori-starlight-backup", version: 1, createdAt: new Date().toISOString() }, ...Object.fromEntries(safetyEntries) }, null, 2)}\n`, "utf8");
  console.log(`恢复前快照：${safetyPath}`);
  const result = await prisma.$transaction(async (tx) => {
    if (mode === "overwrite") for (const table of [...tables].reverse()) await tx[delegates[table]].deleteMany();
    const parents = [];
    const counts = {};
    for (const table of tables) {
      const rows = snapshot[table] || [];
      const model = tx[delegates[table]];
      counts[table] = rows.length;
      for (const source of rows) {
        const row = { ...source };
        if (selfParentTables.has(table) && "parentId" in row) {
          parents.push({ table, id: row.id, parentId: typeof row.parentId === "string" ? row.parentId : null });
          delete row.parentId;
        }
        if (table === "postTags") {
          const postId = String(row.postId || "");
          const tagId = String(row.tagId || "");
          if (!postId || !tagId) throw new Error("postTags 包含无效关联");
          await model.upsert({ where: { postId_tagId: { postId, tagId } }, update: {}, create: { postId, tagId } });
        } else if (mode === "merge") await model.upsert({ where: { id: row.id }, update: row, create: row });
        else await model.create({ data: row });
      }
    }
    for (const item of parents) await tx[delegates[item.table]].update({ where: { id: item.id }, data: { parentId: item.parentId } });
    return counts;
  }, { timeout: 60000, maxWait: 15000 });
  console.log(`恢复完成：${Object.values(result).reduce((sum, count) => sum + count, 0)} 条记录`);
} finally {
  await prisma.$disconnect();
}
