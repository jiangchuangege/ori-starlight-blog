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

async function applyDdl(source, { tolerant = false } = {}) {
  let applied = 0;
  let skipped = 0;
  let failed = 0;
  for (const statement of statements(source)) {
    const sql = idempotent(statement);
    try {
      await prisma.$executeRawUnsafe(sql);
      applied += 1;
    } catch (error) {
      const msg = String(error?.message || error);
      if (BENIGN.test(msg)) {
        skipped += 1;
        continue;
      }
      if (tolerant) {
        failed += 1;
        console.warn(`[ensure-db] best-effort skip (existing install): ${msg.slice(0, 160)}`);
        continue;
      }
      console.error("[ensure-db] failed statement:\n" + sql.slice(0, 500));
      throw error;
    }
  }
  return { applied, skipped, failed };
}

const ddlSource = readFileSync(ddlPath, "utf8");

// Existing installs: most objects already exist, but tables added in later
// releases (e.g. OAuthAccount) must still be created. Apply the DDL best-effort
// (pre-existing-object errors are expected and skipped), then verify the newest
// table really exists so a silent failure fails the boot loudly instead of
// surfacing as a runtime 500.
try {
  await prisma.setting.count();
  console.log("[ensure-db] schema already present, ensuring any new tables exist (best-effort)");
  const r = await applyDdl(ddlSource, { tolerant: true });
  console.log(`[ensure-db] existing-install sync: ${r.applied} applied, ${r.skipped} existed, ${r.failed} skipped-on-error`);
  try {
    await prisma.oauthAccount.count();
  } catch (verifyError) {
    console.error("[ensure-db] OAuthAccount table missing after sync:", String(verifyError?.message || verifyError).slice(0, 200));
    await prisma.$disconnect();
    process.exit(1);
  }
  await prisma.$disconnect();
  process.exit(0);
} catch {
  // Fresh install: fall through to strict DDL application below.
}

const r = await applyDdl(ddlSource);
console.log(`[ensure-db] provider=${provider} schema applied: ${r.applied} created, ${r.skipped} already existed`);
await prisma.$disconnect();
