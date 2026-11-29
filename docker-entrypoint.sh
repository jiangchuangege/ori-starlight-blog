#!/bin/sh
set -eu
mkdir -p "${UPLOAD_DIR:-/data/uploads}" /data/logs /data/backups
export UPLOAD_DIR="${UPLOAD_DIR:-/data/uploads}"
node scripts/ensure-db.mjs
if [ "${SEED_ADMIN:-true}" = "true" ]; then node scripts/seed-admin.mjs; fi
exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
