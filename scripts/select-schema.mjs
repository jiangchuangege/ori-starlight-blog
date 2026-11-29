// Selects the Prisma schema to use based on DB_PROVIDER or DATABASE_URL.
// Prints the schema path (default) or the provider name (with --provider).
// Business code never changes: only the build picks the right generated client.
const url = process.env.DATABASE_URL || "";
const explicit = (process.env.DB_PROVIDER || "").trim().toLowerCase();

const SCHEMA_BY_PROVIDER = {
  sqlite: "prisma/schema.prisma",
  postgresql: "prisma/schema.postgresql.prisma",
  mysql: "prisma/schema.mysql.prisma",
};

function detectProvider() {
  if (explicit) {
    if (SCHEMA_BY_PROVIDER[explicit]) return explicit;
    throw new Error(`Unsupported DB_PROVIDER "${explicit}". Use mysql | postgresql | sqlite.`);
  }
  if (url.startsWith("mysql")) return "mysql";
  if (url.startsWith("postgres")) return "postgresql";
  if (url.startsWith("file:")) return "sqlite";
  // Default to sqlite for local preview / backward compatibility.
  return "sqlite";
}

const provider = detectProvider();
const schema = SCHEMA_BY_PROVIDER[provider];

if (process.argv.includes("--provider")) {
  process.stdout.write(provider);
} else {
  process.stdout.write(schema);
}
