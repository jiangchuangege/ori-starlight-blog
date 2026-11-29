#!/bin/sh
set -eu

# Local-only secrets (gitignored): DATABASE_URL / REDIS_URL / AUTH_SECRET.
[ -f ./deploy.secrets.sh ] && . ./deploy.secrets.sh

export HOSTNAME='0.0.0.0'
export PORT="${PORT:-8000}"
export NODE_ENV=production

if [ -z "${AUTH_SECRET:-}" ]; then
  RUNTIME_ROOT="${TMPDIR:-/tmp}/ori-starlight"
  mkdir -p "$RUNTIME_ROOT"
  if [ ! -f "$RUNTIME_ROOT/.auth-secret" ]; then
    node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64url'))" > "$RUNTIME_ROOT/.auth-secret"
  fi
  AUTH_SECRET=$(cat "$RUNTIME_ROOT/.auth-secret")
  export AUTH_SECRET
fi

PROVIDER=$(node scripts/select-schema.mjs --provider)
echo "[run] database provider=${PROVIDER}"

# SQLite keeps a writable copy under /tmp; external DBs use the provided DATABASE_URL as-is.
if [ "$PROVIDER" = "sqlite" ]; then
  RUNTIME_ROOT="${RUNTIME_ROOT:-${TMPDIR:-/tmp}/ori-starlight}"
  mkdir -p "$RUNTIME_ROOT/uploads" "$RUNTIME_ROOT/backups"
  if [ ! -f "$RUNTIME_ROOT/blog.db" ]; then
    cp prisma/blog.db "$RUNTIME_ROOT/blog.db"
  fi
  export DATABASE_URL="file:$RUNTIME_ROOT/blog.db"
  export UPLOAD_DIR="${UPLOAD_DIR:-$RUNTIME_ROOT/uploads}"
  export BACKUP_DIR="${BACKUP_DIR:-$RUNTIME_ROOT/backups}"
fi

node scripts/ensure-db.mjs
exec node server.js
