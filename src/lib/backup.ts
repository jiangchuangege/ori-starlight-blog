import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { ApiError } from "./api";

export const backupTables = [
  "users", "categories", "tags", "posts", "postVersions", "postTags", "comments", "postLikes", "media", "music", "settings",
  "friendLinks", "guestMessages", "albums", "photos", "timelineEvents", "projects", "libraryItems", "recommendations", "subscribers", "notifications", "searchQueries", "visitEvents", "auditLogs",
] as const;
export type BackupTable = typeof backupTables[number];
export const backupModules = ["posts", "tags", "categories", "comments", "music", "settings", "users", "friendLinks", "messages"] as const;
export type BackupModule = typeof backupModules[number];
export type ConflictStrategy = "skip" | "overwrite";
export type BackupSnapshot = {
  meta: {
    format: "ori-starlight-backup";
    version: 1;
    schemaVersion?: 1;
    createdAt: string;
    modules?: BackupModule[];
    filename?: string;
    taskId?: string;
  };
} & Partial<Record<BackupTable, Record<string, unknown>[]>>;

export const backupDelegates: Record<BackupTable, string> = {
  users: "user", categories: "category", tags: "tag", posts: "post", postVersions: "postVersion", postTags: "postTag",
  comments: "comment", postLikes: "postLike", media: "media", music: "music", settings: "setting", friendLinks: "friendLink",
  guestMessages: "guestMessage", albums: "album", photos: "photo", timelineEvents: "timelineEvent", projects: "project",
  libraryItems: "libraryItem", recommendations: "recommendation", subscribers: "subscriber", notifications: "notification",
  searchQueries: "searchQuery", visitEvents: "visitEvent", auditLogs: "auditLog",
};

export const backupModuleTables: Record<BackupModule, readonly BackupTable[]> = {
  posts: ["posts", "postVersions", "postTags", "postLikes"],
  tags: ["tags"],
  categories: ["categories"],
  comments: ["comments"],
  music: ["music"],
  settings: ["settings"],
  users: ["users"],
  friendLinks: ["friendLinks"],
  messages: ["guestMessages"],
};

type Row = Record<string, unknown>;
type Delegate = {
  findMany(): Promise<Row[]>;
  findUnique(args: { where: Row }): Promise<Row | null>;
  create(args: { data: Row }): Promise<Row>;
  update(args: { where: Row; data: Row }): Promise<Row>;
  upsert(args: { where: Row; update: Row; create: Row }): Promise<Row>;
  deleteMany(): Promise<unknown>;
};
type Database = Record<string, unknown>;
type ExportProgress = { completedTables: number; totalTables: number; table: BackupTable; records: number };
type ImportAction = "create" | "update" | "skip";
type PlannedRow = {
  table: BackupTable;
  source: Row;
  prepared: Row;
  sourceKey: string;
  targetId: string | null;
  targetWhere: Row | null;
  action: ImportAction;
  conflicts: string[];
};
type ModuleSummary = { module: string; total: number; created: number; updated: number; skipped: number; conflicts: number };
type ImportSummary = { total: number; created: number; updated: number; skipped: number; conflicts: number };

const selfParentTables = new Set<BackupTable>(["categories", "comments", "guestMessages"]);
const referenceFields: Partial<Record<BackupTable, Record<string, BackupTable>>> = {
  categories: { parentId: "categories" },
  posts: { categoryId: "categories", authorId: "users" },
  postVersions: { postId: "posts" },
  postTags: { postId: "posts", tagId: "tags" },
  comments: { postId: "posts", parentId: "comments" },
  postLikes: { postId: "posts" },
  media: { uploadedById: "users" },
  guestMessages: { parentId: "guestMessages" },
  photos: { albumId: "albums" },
  notifications: { userId: "users" },
};
const tableModule = new Map<BackupTable, string>();
for (const moduleName of backupModules) for (const table of backupModuleTables[moduleName]) tableModule.set(table, moduleName);

function tableDelegate(database: Database, table: BackupTable): Delegate {
  return database[backupDelegates[table]] as Delegate;
}

function isModule(value: string): value is BackupModule {
  return (backupModules as readonly string[]).includes(value);
}

export function parseBackupModules(values: string[]): BackupModule[] | undefined {
  const raw = values.flatMap((value) => value.split(",")).map((value) => value.trim()).filter(Boolean);
  if (!raw.length) {
    if (values.length) throw new ApiError(400, "请至少选择一个备份模块");
    return undefined;
  }
  const modules: BackupModule[] = [];
  for (const value of raw) {
    if (!isModule(value)) throw new ApiError(400, `不支持的备份模块：${value.slice(0, 80)}`);
    if (!modules.includes(value)) modules.push(value);
  }
  return backupModules.filter((module) => modules.includes(module));
}

export function backupFilename(modules?: BackupModule[], date = new Date()): string {
  const timestamp = date.toISOString().replace(/[:.]/g, "-");
  const suffix = modules?.length === 1 ? `-${modules[0]}` : modules ? "-selected" : "";
  return `ori-starlight-backup${suffix}-${timestamp}.json`;
}

function withoutPasswordHash(source: Row): Row {
  const row = { ...source };
  delete row.passwordHash;
  delete row.password;
  return row;
}

function hasUsablePasswordHash(row: Row): boolean {
  return typeof row.passwordHash === "string" && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(row.passwordHash);
}

function userRowForUpdate(row: Row): Row {
  const safeRow = withoutPasswordHash(row);
  if (hasUsablePasswordHash(row)) safeRow.passwordHash = row.passwordHash;
  return safeRow;
}

async function userRowForCreate(row: Row): Promise<Row> {
  const safeRow = userRowForUpdate(row);
  return { ...safeRow, passwordHash: safeRow.passwordHash || await bcrypt.hash(randomBytes(32).toString("hex"), 12) };
}

export async function exportBackup(modules?: BackupModule[], onProgress?: (progress: ExportProgress) => Promise<void>): Promise<BackupSnapshot> {
  const tables = modules === undefined
    ? [...backupTables]
    : backupTables.filter((table) => modules.some((module) => backupModuleTables[module].includes(table)));
  if (!tables.length) throw new ApiError(400, "请至少选择一个备份模块");
  const entries: Array<readonly [BackupTable, Row[]]> = [];
  for (const table of tables) {
    const rows = await tableDelegate(prisma as unknown as Database, table).findMany();
    const safeRows = table === "users" ? rows.map(withoutPasswordHash) : rows;
    entries.push([table, safeRows] as const);
    await onProgress?.({ completedTables: entries.length, totalTables: tables.length, table, records: safeRows.length });
  }
  const filename = backupFilename(modules);
  return {
    meta: {
      format: "ori-starlight-backup",
      version: 1,
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      ...(modules ? { modules } : {}),
      filename,
    },
    ...Object.fromEntries(entries),
  } as BackupSnapshot;
}

export function validateBackup(value: unknown): BackupSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(400, "备份根节点必须是对象");
  const snapshot = value as Record<string, unknown>;
  if (snapshot.meta !== undefined) {
    const meta = snapshot.meta as Record<string, unknown> | null;
    if (!meta || typeof meta !== "object" || Array.isArray(meta) || meta.format !== "ori-starlight-backup" || meta.version !== 1) {
      throw new ApiError(400, "备份格式或版本不受支持");
    }
    if (meta.schemaVersion !== undefined && meta.schemaVersion !== 1) throw new ApiError(400, "备份 schemaVersion 版本不受支持");
    if (meta.modules !== undefined) {
      if (!Array.isArray(meta.modules) || !meta.modules.length || meta.modules.some((module) => typeof module !== "string" || !isModule(module))) {
        throw new ApiError(400, "备份模块字段无效");
      }
      if (new Set(meta.modules).size !== meta.modules.length) throw new ApiError(400, "备份模块字段不能重复");
      for (const moduleName of meta.modules as BackupModule[]) {
        const primaryTable = backupModuleTables[moduleName][0];
        if (!Array.isArray(snapshot[primaryTable])) throw new ApiError(400, `备份缺少 ${moduleName} 模块的 ${primaryTable} 数组`);
      }
    }
  }
  let count = 0;
  for (const key of Object.keys(snapshot)) {
    if (key === "meta") continue;
    if (!(backupTables as readonly string[]).includes(key)) throw new ApiError(400, `备份包含未知数据表：${key}`);
    const rows = snapshot[key];
    if (!Array.isArray(rows)) throw new ApiError(400, `${key} 必须是数组`);
    count += rows.length;
    if (count > 100_000) throw new ApiError(413, "备份记录总数超过单次恢复上限");
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new ApiError(400, `${key} 包含无效记录`);
      if (key !== "postTags" && typeof (row as Row).id !== "string") throw new ApiError(400, `${key} 的记录缺少有效 ID`);
    }
  }
  return snapshot as BackupSnapshot;
}

function uniqueWhere(table: BackupTable, row: Row): Array<{ field: string; where: Row }> {
  const candidates: Partial<Record<BackupTable, string[]>> = {
    users: ["username", "email"], categories: ["name", "slug"], tags: ["name", "slug"], posts: ["slug"],
    media: ["filename"], settings: ["key"], albums: ["slug"], projects: ["slug"], subscribers: ["email", "token"], searchQueries: ["keyword"],
  };
  const result = (candidates[table] || []).filter((field) => ["string", "number"].includes(typeof row[field])).map((field) => ({ field, where: { [field]: row[field] } }));
  if (table === "postVersions" && typeof row.postId === "string" && Number.isInteger(row.version)) {
    result.push({ field: "postId_version", where: { postId_version: { postId: row.postId, version: row.version } } });
  }
  if (table === "postLikes" && typeof row.postId === "string" && typeof row.fingerprint === "string") {
    result.push({ field: "postId_fingerprint", where: { postId_fingerprint: { postId: row.postId, fingerprint: row.fingerprint } } });
  }
  return result;
}

function sourceKey(table: BackupTable, row: Row): string {
  return table === "postTags" ? `${String(row.postId || "")}:${String(row.tagId || "")}` : String(row.id);
}

function primaryWhere(table: BackupTable, row: Row): Row | null {
  if (table === "postTags") {
    if (typeof row.postId !== "string" || typeof row.tagId !== "string") return null;
    return { postId_tagId: { postId: row.postId, tagId: row.tagId } };
  }
  return typeof row.id === "string" ? { id: row.id } : null;
}

function remapRow(table: BackupTable, source: Row, idMaps: Map<BackupTable, Map<string, string>>): Row {
  const row = { ...source };
  for (const [field, referencedTable] of Object.entries(referenceFields[table] || {})) {
    if (typeof row[field] !== "string") continue;
    row[field] = idMaps.get(referencedTable)?.get(row[field] as string) || row[field];
  }
  return row;
}

async function buildImportPlan(snapshot: BackupSnapshot, conflict: ConflictStrategy, database: Database) {
  const idMaps = new Map<BackupTable, Map<string, string>>();
  const plannedTargets = new Map<BackupTable, Map<string, string>>();
  const plan: PlannedRow[] = [];
  for (const table of backupTables) {
    const rows = snapshot[table] || [];
    const delegate = tableDelegate(database, table);
    for (const source of rows) {
      if (table === "postTags" && (typeof source.postId !== "string" || typeof source.tagId !== "string")) {
        throw new ApiError(400, "postTags 包含无效关联");
      }
      const prepared = remapRow(table, source, idMaps);
      const key = sourceKey(table, source);
      const where = primaryWhere(table, prepared);
      if (!where) throw new ApiError(400, `${table} 的记录缺少有效主键`);
      const matches: Array<{ row: Row; fields: string[] }> = [];
      const byPrimary = await delegate.findUnique({ where });
      if (byPrimary) matches.push({ row: byPrimary, fields: [table === "postTags" ? "postId_tagId" : "id"] });
      for (const candidate of uniqueWhere(table, prepared)) {
        const match = await delegate.findUnique({ where: candidate.where });
        if (!match) continue;
        const existing = matches.find((entry) => String(entry.row.id) === String(match.id));
        if (existing) existing.fields.push(candidate.field);
        else matches.push({ row: match, fields: [candidate.field] });
      }
      if (matches.length > 1 && conflict === "overwrite") {
        throw new ApiError(409, `${table} 的 ${key} 同时冲突多条现有记录，请先手动处理唯一字段`);
      }
      const matched = byPrimary ? matches.find((entry) => String(entry.row.id) === String(byPrimary.id)) : matches[0];
      const targetId = matched && table !== "postTags" ? String(matched.row.id) : null;
      const targetWhere = matched
        ? table === "postTags" ? where : { id: targetId }
        : null;
      const targetKey = table === "postTags" ? JSON.stringify(where) : matched ? String(targetId) : key;
      const usedTargets = plannedTargets.get(table) || new Map<string, string>();
      if (usedTargets.has(targetKey)) throw new ApiError(400, `${table} 内存在重复主键或唯一字段：${key}`);
      usedTargets.set(targetKey, key);
      plannedTargets.set(table, usedTargets);
      if (table !== "postTags") {
        const map = idMaps.get(table) || new Map<string, string>();
        map.set(String(source.id), targetId || String(source.id));
        idMaps.set(table, map);
      }
      plan.push({
        table, source, prepared, sourceKey: key, targetId, targetWhere,
        action: matched ? conflict === "skip" ? "skip" : "update" : "create",
        conflicts: matched?.fields || [],
      });
    }
  }
  return plan;
}

function summarizePlan(plan: PlannedRow[]) {
  const summary: ImportSummary = { total: plan.length, created: 0, updated: 0, skipped: 0, conflicts: 0 };
  const modules = new Map<string, ModuleSummary>();
  for (const entry of plan) {
    const moduleName = tableModule.get(entry.table) || entry.table;
    const item = modules.get(moduleName) || { module: moduleName, total: 0, created: 0, updated: 0, skipped: 0, conflicts: 0 };
    item.total += 1;
    if (entry.action === "create") { summary.created += 1; item.created += 1; }
    else if (entry.action === "update") { summary.updated += 1; item.updated += 1; }
    else { summary.skipped += 1; item.skipped += 1; }
    if (entry.conflicts.length) { summary.conflicts += 1; item.conflicts += 1; }
    modules.set(moduleName, item);
  }
  return { summary, modules: [...modules.values()] };
}

function publicPlan(plan: PlannedRow[], conflict: ConflictStrategy) {
  return {
    dryRun: true as const,
    conflict,
    ...summarizePlan(plan),
    items: plan.slice(0, 500).map((entry) => ({
      module: tableModule.get(entry.table) || entry.table,
      table: entry.table,
      id: entry.sourceKey,
      action: entry.action,
      conflicts: entry.conflicts,
    })),
    itemsTruncated: plan.length > 500,
  };
}

export async function previewBackup(value: unknown, conflict: ConflictStrategy = "skip") {
  const snapshot = validateBackup(value);
  const plan = await buildImportPlan(snapshot, conflict, prisma as unknown as Database);
  return publicPlan(plan, conflict);
}

export async function importBackup(value: unknown, conflict: ConflictStrategy = "skip") {
  const snapshot = validateBackup(value);
  return prisma.$transaction(async (tx) => {
    const database = tx as unknown as Database;
    const plan = await buildImportPlan(snapshot, conflict, database);
    const idMaps = new Map<BackupTable, Map<string, string>>();
    for (const entry of plan) {
      if (entry.table === "postTags") continue;
      const map = idMaps.get(entry.table) || new Map<string, string>();
      map.set(String(entry.source.id), entry.targetId || String(entry.source.id));
      idMaps.set(entry.table, map);
    }
    const deferredParents: Array<{ table: BackupTable; where: Row; parentId: string | null }> = [];
    for (const entry of plan) {
      if (entry.action === "skip") continue;
      const delegate = tableDelegate(database, entry.table);
      let row = remapRow(entry.table, entry.prepared, idMaps);
      if (entry.table === "users") row = entry.action === "create" ? await userRowForCreate(row) : userRowForUpdate(row);
      if (selfParentTables.has(entry.table) && "parentId" in row) {
        deferredParents.push({ table: entry.table, where: entry.action === "create" ? primaryWhere(entry.table, row)! : entry.targetWhere!, parentId: typeof row.parentId === "string" ? row.parentId : null });
        delete row.parentId;
      }
      if (entry.action === "create") await delegate.create({ data: row });
      else {
        delete row.id;
        if (entry.table === "postTags") await delegate.update({ where: entry.targetWhere!, data: {} });
        else await delegate.update({ where: entry.targetWhere!, data: row });
      }
    }
    for (const entry of deferredParents) await tableDelegate(database, entry.table).update({ where: entry.where, data: { parentId: entry.parentId } });
    return {
      dryRun: false as const,
      conflict,
      ...summarizePlan(plan),
      affected: plan.filter((entry) => entry.action !== "skip").length,
      passwordResetRequired: plan.filter((entry) => entry.table === "users" && entry.action === "create" && !hasUsablePasswordHash(entry.source)).length,
    };
  }, { timeout: 120_000, maxWait: 15_000 });
}

export async function restoreBackup(value: unknown, mode: "merge" | "overwrite") {
  const snapshot = validateBackup(value);
  return prisma.$transaction(async (tx) => {
    const database = tx as unknown as Database;
    if (mode === "overwrite") for (const table of [...backupTables].reverse()) await tableDelegate(database, table).deleteMany();
    const deferredParents: Array<{ table: BackupTable; id: string; parentId: string | null }> = [];
    const restored: Record<string, number> = {};
    for (const table of backupTables) {
      const rows = snapshot[table] || [];
      restored[table] = rows.length;
      const delegate = tableDelegate(database, table);
      for (const source of rows) {
        const row = { ...source };
        if (selfParentTables.has(table) && "parentId" in row) {
          deferredParents.push({ table, id: String(row.id), parentId: typeof row.parentId === "string" ? row.parentId : null });
          delete row.parentId;
        }
        if (table === "postTags") {
          const postId = String(row.postId || "");
          const tagId = String(row.tagId || "");
          if (!postId || !tagId) throw new ApiError(400, "postTags 包含无效关联");
          await delegate.upsert({ where: { postId_tagId: { postId, tagId } }, update: {}, create: { postId, tagId } });
        } else if (mode === "merge") {
          await delegate.upsert({ where: { id: row.id }, update: table === "users" ? userRowForUpdate(row) : row, create: table === "users" ? await userRowForCreate(row) : row });
        } else await delegate.create({ data: table === "users" ? await userRowForCreate(row) : row });
      }
    }
    for (const entry of deferredParents) await tableDelegate(database, entry.table).update({ where: { id: entry.id }, data: { parentId: entry.parentId } });
    return { mode, restored, total: Object.values(restored).reduce((sum, count) => sum + count, 0) };
  }, { timeout: 120_000, maxWait: 15_000 });
}
