# 数据库说明

适用版本：1.0.0。权威字段定义见 `prisma/schema.prisma`（SQLite 开发）和 `prisma/schema.postgresql.prisma`（生产）。两者仅 datasource provider 不同，应用查询保持兼容。

## 关系与约束

- `User 1—N Post`，作者删除受约束；`User 1—N Media/AuditLog/Notification`。
- `Category 1—N Post`，分类删除时文章 `categoryId` 置空；Category 通过 `parentId` 自关联，删除父分类不级联误删子分类。
- `Post N—N Tag` 通过 `PostTag(postId,tagId)` 复合主键实现，任一端删除级联中间表。
- `Post 1—N Comment/PostVersion/PostLike`；评论 `parentId` 自关联，父评论删除时子评论保留并断开父级；版本随文章彻底删除。
- `Album 1—N Photo`，相册删除时照片保留但置空 albumId。
- `GuestMessage` 自关联；`Music`、`Media` 独立；`Setting.key` 唯一并按 group/isPublic 索引。
- `Subscriber.email/token` 唯一；`SearchQuery.keyword` 唯一；`PostLike(postId,fingerprint)` 唯一防重复点赞。

## 核心字段与索引

所有 ID 使用 cuid 字符串，时间使用 UTC DateTime；创建时间为 `createdAt`，更新时间为 `updatedAt`。Post 的 `slug` 唯一，发布查询使用 `(status,publishedAt,deletedAt)`、`(categoryId,status)`、`(pinned,publishedAt)`；评论使用 `(postId,status,createdAt)`；音乐使用 `(enabled,sort,deletedAt)`；日志使用 `(createdAt,action)` 和 `(userId,createdAt)`。完整字段默认值、可空性和索引以 Prisma schema 为唯一事实源。

`Setting` 使用键值表：value 统一字符串，布尔/JSON 在服务层解析；`isPublic=false` 的密钥或内部设置绝不能经公开接口返回。密码哈希、AUTH_SECRET、SMTP/S3 密钥不得放入公开设置。

## 状态与删除

Post：draft → scheduled/published → withdrawn → trash；定时发布要求未来时间，发布写 publishedAt。Comment/GuestMessage/FriendLink：pending → approved/rejected；删除优先 deletedAt 软删除。Media/Music/User 支持 deletedAt 或 status 禁用。回收站彻底删除属于 admin 危险操作，必须二次确认并审计。

写操作版本冲突通过 Post.version 和事务保护。文章更新在同一事务中写 PostVersion、更新内容并递增 version。多表标签更新使用事务，唯一冲突返回 409。批量任务逐项收集结果，部分失败响应必须包含失败 ID。

## 迁移与种子

开发：`npm run db:push && npm run db:seed`。生产：`npm run db:migrate` 仅执行已提交迁移，不允许在生产运行 `db push`。迁移前创建 PostgreSQL 快照；需要回滚时使用应用上一版本和迁移前备份，不直接编辑已部署迁移。

种子可重复执行：管理员/编辑、分类标签、文章、Ori 音乐、公开设置、友链、项目、时间线、相册和书影游示例。生产仅创建管理员使用 `scripts/seed-admin.mjs`，要求强 ADMIN_PASSWORD。

## 容量与归档

列表全部分页并限制 pageSize。定期将 90 天前 VisitEvent、180 天前 AuditLog 导出后归档；媒体与备份容量应单独监控。PostgreSQL 建议连接池、慢查询阈值 500ms，媒体放 S3/CDN，数据库只存 URL。
