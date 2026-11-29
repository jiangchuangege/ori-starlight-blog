const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

function sqlStatements(source) {
  return source.replace(/^\s*--.*$/gm, "").split(/;\s*(?:\r?\n|$)/).map((statement) => statement.trim()).filter(Boolean);
}

function indexStatement(statement) {
  return statement.replace(/^CREATE (UNIQUE )?INDEX /, (_, unique) => `CREATE ${unique || ""}INDEX IF NOT EXISTS `);
}

function databaseFile() {
  const url = process.env.DATABASE_URL || "";
  if (!url.startsWith("file:")) throw new Error("运行时迁移仅支持 SQLite DATABASE_URL");
  const filename = decodeURIComponent(url.slice(5).split("?")[0]);
  return path.isAbsolute(filename) ? filename : path.resolve(process.cwd(), filename);
}

async function main() {
  const schemaFile = path.join(__dirname, "..", "prisma", "runtime-schema.sql");
  const statements = sqlStatements(fs.readFileSync(schemaFile, "utf8"));
  const creates = [];
  const additions = [];
  const indexes = [];

  for (const statement of statements) {
    const table = statement.match(/^CREATE TABLE "([^"]+)" \(([\s\S]*)\)$/);
    if (table) {
      const [, tableName, body] = table;
      const existing = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", tableName);
      if (!existing.length) {
        creates.push(statement);
        continue;
      }
      const columns = await prisma.$queryRawUnsafe(`PRAGMA table_info("${tableName.replace(/"/g, '""')}")`);
      const present = new Set(columns.map((column) => column.name));
      for (const line of body.split(/\r?\n/)) {
        const definition = line.trim().replace(/,$/, "");
        const column = definition.match(/^"([^"]+)"\s+/);
        if (column && !present.has(column[1])) additions.push({ tableName, definition });
      }
      continue;
    }
    const index = statement.match(/^CREATE (?:UNIQUE )?INDEX "([^"]+)"/);
    if (index) {
      const existing = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?", index[1]);
      if (!existing.length) indexes.push(indexStatement(statement));
    }
  }

  if (!creates.length && !additions.length && !indexes.length) {
    console.log("Database schema is up to date.");
    return;
  }

  const source = databaseFile();
  if (fs.existsSync(source)) {
    const backupDir = process.env.BACKUP_DIR || path.join(path.dirname(source), "backups");
    fs.mkdirSync(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backup = path.join(backupDir, `blog-pre-migrate-${stamp}.db`);
    fs.copyFileSync(source, backup);
    console.log(`Database backup created: ${backup}`);
  }

  await prisma.$transaction(async (transaction) => {
    for (const statement of creates) await transaction.$executeRawUnsafe(statement);
    for (const { tableName, definition } of additions) {
      await transaction.$executeRawUnsafe(`ALTER TABLE "${tableName.replace(/"/g, '""')}" ADD COLUMN ${definition}`);
    }
    for (const statement of indexes) await transaction.$executeRawUnsafe(statement);
  }, { timeout: 30000 });

  console.log(`Database migration completed: ${creates.length} tables, ${additions.length} columns, ${indexes.length} indexes checked.`);
}

main().catch((error) => {
  console.error("Database migration failed:", error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
