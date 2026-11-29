# 备份与恢复

适用版本：1.0.0。备份包含数据库内容和上传文件两部分，两者缺一可能导致媒体链接无法恢复。

## 应用 JSON 备份

后台“数据备份”可导出/导入文章、版本、标签、分类、评论、媒体、音乐、设置、用户与扩展内容。命令行：

```sh
node scripts/backup.mjs
node scripts/restore.mjs backups/<file>.json --validate
node scripts/restore.mjs backups/<file>.json --apply
```

`--validate` 只检查 JSON 结构、版本、必需字段和引用，不写数据库。`--apply` 前必须先生成当前快照；导入使用事务，失败回滚。密码哈希属于敏感数据，备份文件按机密保存，不通过聊天或公开对象存储传输。

## PostgreSQL 全量备份

```sh
docker compose exec -T postgres pg_dump -U ori -d ori_blog -Fc > backups/ori-$(date +%Y%m%d-%H%M%S).dump
docker compose exec -T postgres pg_dump -U ori -d ori_blog --schema-only > backups/schema-check.sql
```

恢复必须在停止公开写入后，将 dump 恢复到新数据库，执行完整验收再切换 DATABASE_URL。上传目录使用版本化快照或 `tar` 归档；S3 开启版本控制和跨区复制。

## 频率、保留和加密

建议每日全量、每小时 WAL/增量，保留 7 个日备、4 个周备、6 个月备；至少一份异地离线。使用 age/GPG 对备份加密，密钥不与备份同机保存。恢复时校验文件大小、SHA-256、应用 schemaVersion 和数据库迁移版本。

## 演练

每季度在隔离环境演练：准备空数据库 → 恢复 dump → 恢复上传 → 运行迁移 → 种子管理员（不覆盖生产口令）→ 健康与冒烟 → 抽查文章/评论/媒体/音乐 → 记录 RPO/RTO 和问题。损坏备份必须被拒绝，不允许跳过校验部分导入。
