# 升级指南

适用版本：1.0.0。升级前阅读 CHANGELOG、导出 JSON、执行 PostgreSQL 全量备份并验证恢复文件。

1. 在 staging 使用生产数据副本启动目标版本。
2. 比较 `.env.example`，只新增明确需要的配置；旧密钥不写回仓库。
3. 执行 `npm ci`、`npm run typecheck`、`npm test`、构建和冒烟。
4. 审核新迁移，先备份再 `prisma migrate deploy --schema prisma/schema.postgresql.prisma`。
5. 健康通过后切换流量，验证文章、上传、评论、音乐、备份和权限。

依赖升级不得与业务大改混为同一不可回滚发布。Next/Prisma/React 主版本需单独阅读官方迁移说明并更新 Node 兼容矩阵。

回滚时先恢复上一应用镜像和配置，再执行健康与冒烟。数据库向后兼容则无需回滚；不兼容则停止写入，从迁移前备份恢复到隔离数据库后切换。禁止直接修改已应用迁移或在生产执行 `migrate reset`。
