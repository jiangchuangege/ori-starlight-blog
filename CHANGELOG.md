# CHANGELOG

## 1.0.0 - 2026-11-29

### Added

- Next.js 15 + Prisma 一体化博客、SQLite 开发与 PostgreSQL 生产配置。
- Ori 动态背景、移动海报、原声音轨与全局持久化音乐播放器。
- 文章、版本、评论审核、标签分类、搜索、归档、点赞、媒体和站点设置。
- 友链、留言、相册、时间线、项目、书影游、推荐、订阅、通知和统计。
- admin/editor 权限、审计、备份恢复、SEO、PWA、国际化基础与无障碍。
- Docker Compose、Nginx、健康检查、CI、单元/冒烟/浏览器测试和运维文档。

### Operational note

单进程临时文件托管只用于预览；正式持久化使用 PostgreSQL 与持久化上传存储。
