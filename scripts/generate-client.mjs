// Generates the Prisma client for the provider selected by DATABASE_URL / DB_PROVIDER.
// Cross-platform entry point: `node scripts/generate-client.mjs` (no shell substitution needed).
import { execSync } from "node:child_process";

function run(cmd) {
  return execSync(cmd, { encoding: "utf8" }).trim();
}

const provider = run("node scripts/select-schema.mjs --provider");
const schema = run("node scripts/select-schema.mjs");
console.log(`[generate-client] provider=${provider} schema=${schema}`);

execSync(`node node_modules/prisma/build/index.js generate --schema ${schema}`, {
  stdio: "inherit",
});
