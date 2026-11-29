import { PrismaClient } from "@prisma/client";
import { mkdir, writeFile } from "node:fs/promises";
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
const backupDirectory = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), "backups"));
const output = process.argv[2] ? path.resolve(process.argv[2]) : path.join(backupDirectory, `ori-starlight-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
if (!output.toLowerCase().endsWith(".json")) throw new Error("备份文件必须使用 .json 扩展名");
const prisma = new PrismaClient();
try {
  const entries = [];
  for (const table of tables) {
    const delegate = delegates[table];
    if (!prisma[delegate] || typeof prisma[delegate].findMany !== "function") throw new Error(`Prisma 客户端缺少 ${delegate}，请先运行 prisma generate`);
    const rows = await prisma[delegate].findMany();
    entries.push([table, rows]);
    console.log(`${table}: ${rows.length} 条`);
  }
  const snapshot = { meta: { format: "ori-starlight-backup", version: 1, createdAt: new Date().toISOString() }, ...Object.fromEntries(entries) };
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(snapshot, null, 2)}\n`, { encoding: "utf8", flag: "w" });
  console.log(`备份已写入：${output}`);
} finally {
  await prisma.$disconnect();
}
