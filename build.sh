#!/bin/sh
set -eu

export NPM_CONFIG_REGISTRY='https://registry.npmjs.org/'
export NEXT_TELEMETRY_DISABLED=1
export NODE_ENV=production
export ASSET_VERSION=$(node -e "process.stdout.write(JSON.parse(require('fs').readFileSync('assets-version.json', 'utf8')).version_id)")
# Media only: /_assets/<version>/ is the versioned static mount.
# Next's own /_next/static files are served by the app server and must stay unprefixed.
export NEXT_PUBLIC_ASSET_BASE="/_assets/${ASSET_VERSION}"
export NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://37mkhyttc0sxa1bnxr8.traesite.cn}"
export AUTH_SECRET="${AUTH_SECRET:-build-only-secret-not-used-by-runtime-2026}"
# DATABASE_URL selects the provider: file: -> sqlite, postgresql:// -> pg, mysql:// -> mysql.
export DATABASE_URL="${DATABASE_URL:-file:./blog.db}"
# Local-only secrets (gitignored): DATABASE_URL / REDIS_URL / AUTH_SECRET.
[ -f ./deploy.secrets.sh ] && . ./deploy.secrets.sh

PROVIDER=$(node scripts/select-schema.mjs --provider)
SCHEMA=$(node scripts/select-schema.mjs)
echo "[build] provider=${PROVIDER} schema=${SCHEMA}"

npm ci --include=dev --registry='https://registry.npmjs.org/'
node scripts/generate-client.mjs

# Generate the DDL for the selected provider. The standalone runtime does not ship
# the Prisma CLI, so the app applies this script at startup instead of `db push`.
npx prisma migrate diff --from-empty --to-schema-datamodel "$SCHEMA" --script --output prisma/runtime-schema.sql
printf '%s' "$PROVIDER" > prisma/runtime-schema.provider

npx next build

rm -rf dist
mkdir -p dist
cp -R .next/standalone/. dist/
mkdir -p dist/.next
rm -rf dist/.next/static
cp -R .next/static dist/.next/static
cp -R public dist/public
mkdir -p dist/prisma dist/scripts
cp "$SCHEMA" dist/prisma/
cp prisma/runtime-schema.sql dist/prisma/runtime-schema.sql
cp prisma/runtime-schema.provider dist/prisma/runtime-schema.provider
if [ "$PROVIDER" = "sqlite" ]; then
  [ -f prisma/blog.db ] && cp prisma/blog.db dist/prisma/blog.db
  [ -f scripts/runtime-migrate.cjs ] && cp scripts/runtime-migrate.cjs dist/scripts/runtime-migrate.cjs
fi
cp scripts/select-schema.mjs dist/scripts/select-schema.mjs
cp scripts/ensure-db.mjs dist/scripts/ensure-db.mjs
cp run.sh dist/run.sh
chmod 755 dist/run.sh
