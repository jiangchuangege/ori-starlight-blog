#!/bin/sh
# MySQL 每日逻辑备份：mysqldump 导出后 gzip 压缩，并按保留天数清理旧文件。
#
# 用法：
#   DATABASE_URL='mysql://user:pass@host:3306/dbname' sh scripts/backup-mysql.sh
# 可选环境变量：
#   BACKUP_DIR  备份目录，默认 ./backups
#   KEEP_DAYS   保留天数，默认 14
#
# 定时任务（每天 03:30）：
#   30 3 * * * cd /path/to/blog && DATABASE_URL='mysql://user:pass@host:3306/dbname' /bin/sh scripts/backup-mysql.sh >> /var/log/ori-backup.log 2>&1
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[backup] 缺少 DATABASE_URL，请先导出 mysql://user:pass@host:3306/dbname" >&2
  exit 1
fi

case "$DATABASE_URL" in
  mysql://*) ;;
  *) echo "[backup] 仅支持 MySQL，当前 DATABASE_URL 不是 mysql:// 开头" >&2; exit 1 ;;
esac

BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
command -v mysqldump >/dev/null 2>&1 || { echo "[backup] 未找到 mysqldump，请先安装 mysql-client" >&2; exit 1; }

rest="${DATABASE_URL#mysql://}"
credentials="${rest%%@*}"
hostpart="${rest#*@}"
db_user="${credentials%%:*}"
db_pass="${credentials#*:}"
db_pass="${db_pass%%\?*}"
db_host="${hostpart%%/*}"
db_name="${hostpart#*/}"
db_name="${db_name%%\?*}"
if [ "$db_host" = "${db_host#*:}" ]; then
  db_port=3306
else
  db_port="${db_host#*:}"
  db_host="${db_host%%:*}"
fi

[ -n "$db_user" ] && [ -n "$db_name" ] || { echo "[backup] 无法从 DATABASE_URL 解析用户名或库名" >&2; exit 1; }

mkdir -p "$BACKUP_DIR"
stamp=$(date +%Y%m%d-%H%M%S)
target="$BACKUP_DIR/${db_name}-${stamp}.sql.gz"
tmp="$target.part"

echo "[backup] $(date '+%F %T') 开始备份 ${db_user}@${db_host}:${db_port}/${db_name}"

# --single-transaction：InnoDB 一致性快照，不锁表；--no-tablespaces：兼容低权限账号
if ! MYSQL_PWD="$db_pass" mysqldump \
  --host="$db_host" --port="$db_port" --user="$db_user" \
  --single-transaction --quick --skip-lock-tables --no-tablespaces \
  --default-character-set=utf8mb4 \
  "$db_name" | gzip -9 > "$tmp"; then
  rm -f "$tmp"
  echo "[backup] 备份失败，已删除不完整文件" >&2
  exit 1
fi

if [ ! -s "$tmp" ] || ! gzip -t "$tmp" 2>/dev/null; then
  rm -f "$tmp"
  echo "[backup] 备份文件为空或已损坏" >&2
  exit 1
fi

mv "$tmp" "$target"
echo "[backup] 完成：$target ($(du -h "$target" | cut -f1))"

removed=$(find "$BACKUP_DIR" -name "${db_name}-*.sql.gz" -type f -mtime +"$KEEP_DAYS" -print -delete | wc -l | tr -d ' ')
if [ "$removed" -gt 0 ]; then
  echo "[backup] 已清理 ${removed} 个超过 ${KEEP_DAYS} 天的旧备份"
fi
echo "[backup] 当前保留 $(find "$BACKUP_DIR" -name "${db_name}-*.sql.gz" -type f | wc -l | tr -d ' ') 份备份"

# 恢复方式：
#   gunzip -c backups/ori_blog-20261129-033000.sql.gz | mysql -h HOST -u USER -p ori_blog
