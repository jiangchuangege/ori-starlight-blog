# CHANGELOG

## Unreleased

### Added

- Markdown 渲染支持 **Mermaid**：文章中的 ` ```mermaid ` 代码块会在客户端动态加载并渲染为 SVG 架构图/流程图，修复架构图显示为原始代码的问题；仅在出现 mermaid 图时才加载依赖，不影响首屏；渲染失败时回退显示源码。
- **Mermaid 架构图支持放大查看**：点击图（或悬停右上角「放大」按钮）打开全屏查看器，支持滚轮缩放、拖动平移、按钮缩放/重置，ESC 关闭，便于查看大图细节。

### Fixed

- 修复 Mermaid 放大查看器中架构图尺寸塌缩变小的问题：改用读取 SVG `viewBox` 比例精确计算 contain 到 90vw×78vh 的像素尺寸，确保图最大化显示；遮罩改为纯黑，避免透出后方文章内容。

## 1.1.0 - 2026-11-30

### Added

- 实现 **QQ 第三方登录**：新增 `GET /api/v1/auth/qq`（跳转 QQ 授权）与 `GET /api/v1/auth/qq/callback`（换 token、取资料、自动建号/登录），登录页在开关开启时显示「使用 QQ 登录」按钮；state 用 Redis 一次性消费防 CSRF。
- 新增 `OAuthAccount` 表存储第三方账号绑定关系（provider + openid 唯一），与 `User` 级联。
- 文章封面支持 GIF/WebP 动图（浏览器原生播放）与 mp4/WebM 视频封面（静音循环；列表卡片只显示首帧、桌面悬停播放、触屏进入视口播放，详情页自动播放，全局同一时刻只解码一个视频），统一由 `CoverMedia` 组件渲染，静态图行为不变。
- 大文件直传对象存储：新增 `POST /api/v1/media/presign`（签发预签名 PUT 地址）与 `POST /api/v1/media/complete`（校验对象、去重、登记媒体记录），`storage.ts` 增加 `validateUploadMeta`、`createPresignedUpload`、`verifyUploadedObject`、`publicUrlForKey`。
- 前端 `uploadFile` 自动分流：媒体文件 >9MB 走浏览器直传 COS，≤9MB 保留 multipart（含服务端图片处理）。
- 新增文档 [docs/STORAGE.md](docs/STORAGE.md)：对象存储（腾讯云 COS）开通、最小权限子账号、大文件直传原理、CORS 跨域配置与验证、故障排查。

### Changed

- `scripts/ensure-db.mjs`：已有库不再整体跳过 DDL，改为**幂等补建缺失的表**（已有对象的报错忽略），并校验最新表存在，避免后续版本加表在生产建不出来。

### Fixed

- Markdown 导入：`title` 不再强制要求写在 frontmatter，依次回退到正文开头的第一个 `#` 一级标题（并从正文中移除该行，避免与文章标题重复渲染）、文件名（去扩展名）；修复无 frontmatter 的文档导入时报「title 字段缺失或为空」而失败的问题。
- 修复上传 >10MB 文件（如 mp4 封面、大音乐）时报「服务器返回了无法识别的响应」的问题。根因为托管平台函数运行时对请求体有约 10MB 硬上限，超限连接被掐断；改为字节不经过服务器、浏览器直传对象存储后解决。
- 上传错误提示补充 HTTP 状态码与响应摘要，便于定位（如 CORS 未配置导致的直传失败）。
- 修复后台保存站点设置时报「服务器暂时无法处理请求」：MySQL 的 `AuditLog.detail` 为 `VarChar(768)`，一次保存较多设置项时审计详情超长触发 `P2000`，导致整个请求 500。现在按列宽截断审计详情。
- 修复首页/列表页存在多个动态封面视频时明显卡顿：列表卡片改为**只显示首帧、桌面悬停才播放、移开暂停**，触屏设备进入视口才播放；并增加**全局单视频解码限制**（同一时刻只有一个封面视频在播放）。文章详情页封面仍保持自动播放；后台文章编辑器的封面预览同样改为悬停播放，避免编辑大体积视频时持续解码。

### Docs

- README 新增「第三方登录（QQ）」配置指引；原「OAuth 未实现」占位说明改为「QQ 已实现，GitHub/Google/微信仍为预留」。
- README 封面说明、环境变量说明、文档索引同步更新；ARCHITECTURE-ZH 新增「大文件直传」小节并链接 STORAGE.md。
- STORAGE.md 新增「修改存储配置 / 切换到其他 S3 兼容存储（阿里云 OSS）」章节：COS↔OSS 变量对照、OSS endpoint/公有读域名差异、RAM 最小权限策略、OSS CORS 配置与验证、切换后验证清单。
- 新增 CONFIG.md：数据库与 COS 配置逐行说明（改哪个文件、每行含义、本地/线上差异、改完验证与常见错误）。
- STORAGE.md 3.5 同步封面视频播放新行为（列表悬停播放、详情页自动播放、全局单视频解码）。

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
