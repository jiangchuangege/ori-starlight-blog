// Runtime schema sync, dispatched by provider:
//   sqlite            -> scripts/runtime-migrate.cjs (idempotent ALTER TABLE diff)
//   postgresql/mysql  -> Prisma CLI `db push` when available (Docker image),
//                        otherwise apply the build-time DDL script
//                        (Next standalone does not ship the ~100MB Prisma CLI).
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

function run(cmd) {
  return execSync(cmd, { encoding: "utf8" }).trim();
}

const provider = run("node scripts/select-schema.mjs --provider");
const prismaCli = "node_modules/prisma/build/index.js";

if (provider === "sqlite") {
  if (existsSync("scripts/runtime-migrate.cjs")) {
    console.log("[ensure-db] provider=sqlite, running runtime migration");
    execSync("node scripts/runtime-migrate.cjs", { stdio: "inherit" });
  } else {
    console.log("[ensure-db] provider=sqlite but runtime-migrate.cjs missing, skipping");
  }
  process.exit(0);
}

if (existsSync(prismaCli)) {
  const schema = run("node scripts/select-schema.mjs");
  console.log(`[ensure-db] provider=${provider}, syncing via prisma db push (${schema})`);
  try {
    execSync(`node ${prismaCli} db push --schema ${schema} --skip-generate`, { stdio: "inherit" });
    console.log("[ensure-db] schema sync complete");
    process.exit(0);
  } catch (error) {
    console.error("[ensure-db] db push failed:", error.message);
    process.exit(1);
  }
}

const ddlPath = "prisma/runtime-schema.sql";
const markerPath = "prisma/runtime-schema.provider";
if (!existsSync(ddlPath)) {
  console.error("[ensure-db] missing prisma/runtime-schema.sql; cannot create tables without the Prisma CLI");
  process.exit(1);
}
const generatedFor = existsSync(markerPath) ? readFileSync(markerPath, "utf8").trim() : "";
if (generatedFor && generatedFor !== provider) {
  console.error(`[ensure-db] runtime-schema.sql was generated for "${generatedFor}" but provider is "${provider}"`);
  process.exit(1);
}

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

// Existing installs (tables already created) skip the DDL entirely: faster cold
// starts and no dependency on DDL succeeding on every boot.
try {
  await prisma.setting.count();
  console.log("[ensure-db] schema already present, skipping DDL");
  await prisma.$disconnect();
  process.exit(0);
} catch {
  // Fall through to the bootstrap DDL below.
}

function statements(source) {
  return source
    .replace(/^\s*--.*$/gm, "")
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

// Make repeated startups safe: skip objects that already exist.
const IDEMPOTENT = [
  [/^CREATE TABLE /i, "CREATE TABLE IF NOT EXISTS "],
  [/^CREATE UNIQUE INDEX /i, "CREATE UNIQUE INDEX IF NOT EXISTS "],
  [/^CREATE INDEX /i, "CREATE INDEX IF NOT EXISTS "],
];
const BENIGN = /already exists|duplicate|duplicat|已存在/i;

function idempotent(statement) {
  for (const [pattern, replacement] of IDEMPOTENT) {
    if (pattern.test(statement)) return statement.replace(pattern, replacement);
  }
  return statement;
}

let applied = 0;
let skipped = 0;
for (const statement of statements(readFileSync(ddlPath, "utf8"))) {
  const sql = idempotent(statement);
  try {
    await prisma.$executeRawUnsafe(sql);
    applied += 1;
  } catch (error) {
    if (BENIGN.test(String(error?.message || error))) {
      skipped += 1;
      continue;
    }
    console.error("[ensure-db] failed statement:\n" + sql.slice(0, 500));
    throw error;
  }
}

console.log(`[ensure-db] provider=${provider} schema applied: ${applied} created, ${skipped} already existed`);
await prisma.$disconnect();
