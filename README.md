# 星屿日志 · Ori Starlight Blog

以 Ori 森林为动态背景的完整二次元个人博客。Next.js App Router 一体化实现前台、管理端、REST API、Prisma ORM、文件存储与全局音乐播放器。默认中文，提供英文语言包基础。

> 📖 **完整架构与搭建文档（中文）**：[docs/ARCHITECTURE-ZH.md](docs/ARCHITECTURE-ZH.md)
> 含 12 张架构图（分层架构、请求生命周期、部署拓扑、ER 图、缓存降级、文章状态机、构建流水线）、Windows / Linux 分步搭建教程、部署与自动化备份运维手册、38 张表与 59 个 API 说明。

## 已实现能力

- 前台：Hero 打字机、视频背景/移动海报降级、文章三种布局、搜索/筛选/排序/分页、归档、标签分类、Markdown/代码/数学/目录/灯箱、阅读进度、评论审核、点赞、防重复、分享、音乐歌词同步。
- 内容页：关于、友链申请、留言、相册灯箱、时间线、项目、书影游、收藏推荐、订阅、通知、访问统计、隐私政策、用户协议、404/500/离线/维护页。
- 管理端：JWT HttpOnly 会话、admin/editor 权限、仪表盘、文章版本和 Markdown 编辑、评论审核、媒体上传、音乐、标签分类、站点设置、用户、日志、JSON 备份恢复、admin 五类统一回收站，以及扩展内容管理。
- 系统：统一响应、Zod 校验、bcrypt、登录限流、Origin/CSRF 检查、审计日志、上传 MIME/扩展名/大小/文件头校验、local/S3 存储、SEO、RSS/Atom、PWA、暗色/亮色、响应式与可访问性基础支持。
- 交付：SQLite 开发、PostgreSQL 生产 schema、Docker Compose、Nginx、健康检查、备份脚本、Vitest、Playwright 和 API 冒烟测试。

## 技术栈与分层

Next.js 15 / React 19 / TypeScript / Tailwind CSS / Framer Motion / Prisma 6 / PostgreSQL 16（开发可用 SQLite）/ jose JWT / bcryptjs / Docker / Nginx。

```
src/
  app/                 展示层与 Route Handlers（页面、API、SEO）
  components/          前台交互、全局播放器、后台组件
  server/              前台查询服务
  lib/                 认证、数据库、安全、校验、存储等基础设施
  i18n/                中文默认语言包与英文预留
prisma/                SQLite/PostgreSQL schema、迁移、种子
public/                Ori 视频、海报、音乐、PWA 静态资源
scripts/               管理员种子、备份、恢复
nginx/                 反向代理、限流、HTTPS 示例
tests/                 单元、API 冒烟和 Playwright 测试
docs/                  API、数据库、部署、安全、运维文档
```

## 本地快速开始

要求 Node.js 20.9+ 和 npm。

```sh
npm install
cp .env.example .env
# Windows: Copy-Item .env.example .env
npm run db:push
npm run db:seed
npm run dev
```

打开 `http://localhost:3000`。后台为 `/admin`，开发种子管理员为 `admin / ChangeMe_123456`，仅用于本地；首次部署后必须修改。

常用命令：

```sh
npm run typecheck       # TypeScript 严格检查
npm test                # 工具函数与校验单元测试
npm run build           # SQLite 构建
npm run test:smoke      # 对运行中的站点执行 API 冒烟
npm run test:e2e        # 桌面/移动端关键页面测试
```

安全冒烟默认只检查公开端点和匿名权限。对隔离测试站点设置 `TEST_SECURITY=1`、`TEST_ADMIN_PASSWORD`（可选 `TEST_ADMIN_USERNAME`、`TEST_BASE_URL`）后再运行 `npm run test:smoke`，会实际创建并清理测试文章与普通账号，验证 public/login/password/private、定时、下线、草稿、搜索和评论越权；不要在未备份的生产库上执行这组写测试。

## 生产部署（PostgreSQL）

生产持久化必须使用外部 PostgreSQL 或随 Compose 启动的数据库，不要把 SQLite 文件放在临时目录当作持久化数据库。

1. 复制 `.env.example` 为 `.env`，设置至少 32 位随机 `AUTH_SECRET`、强 `ADMIN_PASSWORD`、`POSTGRES_PASSWORD` 和真实 `NEXT_PUBLIC_SITE_URL`。
2. 执行 `docker compose up -d --build`。
3. 容器入口自动运行 `prisma migrate deploy` 和幂等管理员种子。
4. 访问 `http://localhost:8080/admin`，确认 `/api/v1/health`、登录、文章、上传与音乐。
5. 在后台上传背景视频、海报与音乐。挂载卷会持久化数据库、上传、日志和备份。

HTTPS、Nginx、回滚与灾备详见 [部署文档](docs/DEPLOYMENT.md)。API、数据库、安全和测试分别见 `docs/`。

## 环境变量

| 变量 | 必需 | 说明 |
|---|---|---|
| `DATABASE_URL` | 是 | 按前缀自动选择数据库：`file:./blog.db`（SQLite）、`postgresql://...`、`mysql://...`；也可用 `DB_PROVIDER` 强制指定 |
| `DB_PROVIDER` | 否 | `sqlite` / `postgresql` / `mysql`，留空则按 `DATABASE_URL` 自动识别 |
| `AUTH_SECRET` | 生产是 | JWT 签名密钥，至少 32 个随机字符 |
| `NEXT_PUBLIC_SITE_URL` | 生产是 | SEO canonical/OG/RSS 使用的站点根 URL |
| `ADMIN_USERNAME/EMAIL/PASSWORD` | 生产是 | 幂等管理员种子，密码至少 12 位 |
| `POSTGRES_USER/PASSWORD/DB` | Compose 是 | PostgreSQL 数据库账号 |
| `PORT` | 否 | Next.js 监听端口，默认开发 3000 |
| `STORAGE_DRIVER` | 否 | `local` 或 `s3` |
| `UPLOAD_DIR` | 否 | 本地上传目录；Docker 默认 `/data/uploads` |
| `MAX_IMAGE_MB/MAX_AUDIO_MB/MAX_VIDEO_MB` | 否 | 上传上限，默认 10/50/200 |
| `S3_REGION/BUCKET/ENDPOINT/PUBLIC_URL` | S3 时 | S3 兼容存储配置；受保护附件应为私有桶，下载接口签发 120 秒签名 URL |
| `S3_ACCESS_KEY_ID/SECRET_ACCESS_KEY` | S3 时 | 对象存储密钥，仅放环境变量 |
| `ALLOWED_ORIGINS` | 否 | 允许跨域来源，逗号分隔；默认同源 |
| `SMTP_*` | 邮件时 | 邮件服务预留配置 |
| OAuth（QQ/GitHub/Google/微信） | 否 | QQ 登录已实现，在「后台 → 注册与集成」填 Client ID/Secret 并开启即可；GitHub/Google/微信仅预留配置字段，回调路由未交付，保存不等于已连通 |
| `REDIS_URL` | 否 | 配置后启用分布式缓存、限流计数与调度器锁；不配置则自动降级为单进程内存实现 |

`.env`、凭据和备份不得提交到 Git。密钥轮换与恢复流程见安全文档。对象存储开通、最小权限子账号、以及**大文件直传所需的 CORS 跨域配置**见 [STORAGE.md](docs/STORAGE.md)。

## 第三方登录（QQ）

QQ 登录已内置可用；GitHub / Google / 微信目前只预留了配置字段，尚未交付回调路由。

1. 在 [QQ 互联](https://connect.qq.com) 创建「网站应用」，站点域名需与线上一致（QQ 通常要求域名已备案）。
2. 回调地址**精确**填写：`https://你的域名/api/v1/auth/qq/callback`（必须与后台「站点 URL」完全一致，含协议和末尾无斜杠，否则 QQ 会拒绝回调）。
3. 应用审核通过后拿到 **App ID**（Client ID）和 **App Key**（Client Secret）。
4. 后台 → 注册与集成 → 打开「QQ 登录」→ 填入 Client ID / Client Secret → 保存。
5. 前台 `/login` 会出现「使用 QQ 登录」按钮。

行为说明：

- 首次 QQ 登录自动创建一个普通用户账号（用户名取自 QQ 昵称，密码为随机值，只能用 QQ 登录）。
- 若「注册需要审核」开启，新建账号为**待审核**状态，登录后会提示等待管理员通过；老用户不受影响。
- 若「开放用户注册」关闭，QQ 首次登录也会被拒绝（防止绕过注册开关）。
- QQ 绑定关系、access_token 等只存服务端（`OAuthAccount` 表），不会暴露到前台；state 参数用 Redis 一次性消费防 CSRF。

## 数据备份

```sh
node scripts/backup.mjs
node scripts/restore.mjs <backup-file.json> --validate
node scripts/restore.mjs <backup-file.json> --apply
```

恢复前先校验并生成当前数据快照；生产 PostgreSQL 同时建议使用 `pg_dump`。详见 [备份恢复](docs/BACKUP.md)。

## 文档与支持

- [API](docs/API.md) · [数据库](docs/DATABASE.md) · [部署](docs/DEPLOYMENT.md)
- [配置指南（数据库 / COS 逐行说明）](docs/CONFIG.md)
- [文件存储与对象存储（COS 开通 / 大文件直传 / CORS）](docs/STORAGE.md)
- [备份](docs/BACKUP.md) · [安全](docs/SECURITY.md) · [测试验收](docs/TESTING.md)
- [性能](docs/PERFORMANCE.md) · [可访问性](docs/ACCESSIBILITY.md) · [国际化](docs/I18N.md)
- [运维](docs/OPERATIONS.md) · [贡献](docs/CONTRIBUTING.md) · [变更记录](CHANGELOG.md)

## 如何写博客（完整手册）

> 本章与管理端 `/admin/help` 使用同一套真实规则。帮助中心支持全文搜索、折叠浏览，并用前台同一个 Markdown 组件展示实时渲染；编辑器工具栏「速查」也可插入示例。
>
> 能力边界统一分为：**界面可直接操作**、**仅 API/数据层支持**、**当前未实现**。数据库模型、设置字段或菜单文字存在，不等于完整界面功能已经交付。

### 1. 写作入口、字段与保存

新文章入口为 `/admin/posts/new`，已有文章从 `/admin/posts` 编辑。首次保存成功后才获得文章 ID 并跳转编辑地址。

| 字段/操作 | 真实规则 |
|---|---|
| 标题、正文 | 均必填；标题最长 120 字，正文 API 最大 2,000,000 字符。 |
| Slug | 最长 160 字符；留空可由标题生成。服务端转小写，保留 Unicode 字母/数字，其他片段转连字符。手动改 Slug 前，标题变化会同步生成。 |
| 旧链接 | Slug 更新会写 `PostRedirect`；仅目标文章**已发布、已到发布时间、未下线、未删除且非 private** 时，旧 `/posts/旧slug` 经中间件 301 到新地址。重定向查询不缓存，草稿、回收站和私密目标不跳转，admin 可在 Slug 重定向页检查。 |
| 摘要 | 编辑器最多 300 字，API 最多 500 字。留空时去掉代码块、HTML、图片与 Markdown 标记，当前固定截取 240 字；`autoExcerptLength` 设置尚未参与生成。 |
| 封面 | 可上传、拖拽或填写站内/HTTP(S) URL。支持静态图、GIF/WebP 动图（浏览器原生播放）和 **mp4/WebM 视频**（静音循环）。视频在**列表页只显示首帧、鼠标悬停才播放**，**文章详情页封面自动播放**；同一时刻只解码一个封面视频，避免多视频同播卡顿。默认图片 ≤10MB、视频 ≤200MB；**超过 9MB 的大文件由浏览器直传对象存储**（详见 [STORAGE.md](docs/STORAGE.md)）。建议 16:9、主体居中；没有裁剪器、媒体库选择器或独立 alt 字段，详情页 alt 使用文章标题。更换封面不自动删除旧媒体。 |
| 分类 | 非必填，编辑器只能单选已有分类或留空；父子分类在 `/admin/categories` 维护。 |
| 标签 | 只能搜索并勾选已有标签，不能回车新建；API 最多 30 个。标签在 `/admin/tags` 维护，建议 3–8 个只是写作建议。 |
| 语言 | 可选 `zh-CN`、`zh-TW`、`en`、`ja`。 |
| SEO | 留空分别回退文章标题和摘要。编辑器保存按 60/160 字校验，输入框上限 80/200，底层 API 上限 100/300。前台输出 canonical、OG、Twitter 卡片和 Article/BreadcrumbList JSON-LD。 |
| 置顶与互动 | 编辑器可设置置顶；`allowComments`、`allowLikes` 默认 `true`，但基本编辑表单没有开关，只能经文章 API 按篇修改。 |
| 保存与预览 | `Ctrl/Cmd+S` 或「保存文章」写服务端。编辑/分栏/预览是本地视图；已发布文章可新标签打开前台，当前没有临时签名预览链接。 |
| 导出 | 已有文章可「导出 MD」，包含 frontmatter 与正文并写审计。 |

### 2. 工具栏、快捷键与预览差异

- 按钮提供加粗、斜体、删除线、二级标题、引用、无序列表、行内代码、链接、图片和两列表格；「插图」支持多图，「速查」可插入示例。
- 正文 textarea 中：`Ctrl/Cmd+B` 加粗、`Ctrl/Cmd+I` 斜体、`Ctrl/Cmd+K` 链接、`Ctrl/Cmd+S` 保存，`Tab` 插入两个空格；全屏可用按钮切换，`Esc` 退出。
- 当前没有工具栏代码块、任务列表、公式按钮，也没有 `Ctrl/Cmd+H/P` 等额外绑定；对应源码可从「速查」插入。
- 分栏预览只启用 GFM 与语法高亮，不支持滚动同步、手机视口模拟或独立暗色预览。
- 前台额外启用 KaTeX、H2/H3 目录锚点、代码复制和图片灯箱。公式、目录、灯箱必须在帮助中心实时示例或真实前台再验收。

### 3. Markdown 语法与实际渲染

下表是源码示例与当前行为；`/admin/help` 的「Markdown 语法与真实渲染」会逐项实际渲染同组示例。

| 语法 | 示例 | 当前渲染行为 |
|---|---|---|
| 标题 | `# 一级`、`## 二级`、`### 三级` | 正常标题；目录只提取 H2/H3，并处理重复锚点。 |
| 粗体/斜体/删除线 | `**粗体**`、`*斜体*`、`~~删除线~~` | 对应行内样式。 |
| 转义 | `\*不是斜体\*` | 反斜线阻止标记解析。 |
| 引用 | `> 引用内容` | 带左边框的引用块。 |
| 无序/有序列表 | `- 项目`、`1. 第一步` | 项目符号/数字编号。 |
| 任务列表 | `- [x] 已完成`、`- [ ] 待处理` | GFM 展示复选框，不是可编辑任务。 |
| 链接 | `[站外](https://example.com)`、`[归档](/archive)` | HTTP(S) 外链新窗口并带 `noopener noreferrer`。 |
| 图片 | `![星屿海报](/images/poster.jpg)` | 前台懒加载、点击灯箱；应写准确 alt。 |
| 行内代码 | `` `npm run dev` `` | 等宽行内代码。 |
| 围栏代码块 | ` ```ts ` + 代码 + ` ``` ` | 按语言高亮，前台有复制按钮；当前没有行号渲染。 |
| 表格 | `\| A \| B \|` 与下一行 `\| --- \| --- \|` | GFM 表格，容器可横向滚动。 |
| 分割线 | `---` | 水平线。 |
| 脚注 | `正文[^note]` + `[^note]: 定义` | GFM 脚注引用与定义。 |
| 数学公式 | `$E=mc^2$`、块级 `$$...$$` | 前台/帮助中心用 KaTeX；编辑器分栏显示源码。 |
| Mermaid | ` ```mermaid ` + 图源码 + ` ``` ` | **只按普通代码块显示**，不生成图；`mermaidEnabled` 只是配置字段。 |
| 原始 HTML | `<kbd>Ctrl</kbd>` | 未启用 `rehype-raw`，不会作为可信 HTML 渲染；没有所谓白名单直渲。 |

### 4. 粘贴、拖拽、图片处理与媒体库

- 正文 textarea 可 `Ctrl/Cmd+V` 粘贴剪贴板图片，也可拖入图片或用「插图」多选；成功后按 `![原文件名](URL)` 插入。纯文本粘贴保持原行为，混合拖拽只处理 `image/*`。
- 正文默认单图最大 10MB，可由 `MAX_IMAGE_MB` 改服务端上限；编辑器仍按 10MB 预检，提高服务端上限也需同步调整客户端。正文上传只有整体进行提示，没有逐图百分比/逐图重试。
- 服务端校验 MIME、扩展名、大小和魔数，支持 JPG/JPEG、PNG、GIF、WebP、AVIF，禁止 SVG。
- 非 GIF 默认最大宽 2400px、不放大、WebP 质量 82，发生变化时保留原图；可配置 AVIF 优先（质量 55）、关闭转换/保留原图或文字水印。处理失败回退原图，**不会自动生成多尺寸缩略图**。
- alt 默认只是清理后的文件名，不做图片内容理解；上传后必须手动改成描述性 alt。Markdown 外链图片不会因粘贴/导入自动转存。
- `/admin/media` 每批最多 20 个，有逐项进度与失败重试，并支持分组、复制 URL、引用检测、软删除和恢复。媒体软删除不清理物理文件；统一回收站中的彻底删除是另一动作，见第 6 节。

### 5. 自动保存、版本、冲突与阅读时长

**自动保存**

- 有未保存修改时，停止变化约 800ms 后写当前浏览器 localStorage：`admin:post-draft:new` 或 `admin:post-draft:<文章ID>`，不是跨设备同步。
- 新文章只写本地草稿，不会定时自动创建服务端文章。
- 已有文章只有处于 `draft`、标题/正文非空且有修改时，停止变化约 5 秒后自动 PATCH；发布后或定时状态不自动写服务端，autosave 不增加版本号。
- 新文章会直接载入本地草稿；已有文章可「恢复草稿/忽略」。有未保存修改时刷新、关闭和站内链接离开会提醒。没有离线队列或自动重放保证，断网/会话恢复后应核对再手动保存。

**版本与协作**

- 新建生成 v1；非 autosave 更新才递增并保存标题、摘要、正文，服务端保留最近 100 版。
- 「版本历史」可展开原始标题、摘要、Markdown 并恢复；展开后点「对比当前」进行**行级 diff**（+新增/-删除与行数统计）。没有字符级高亮、任意两版互相比对或命名版本。
- 恢复需二次确认，只恢复标题/摘要/正文并生成新版本，不恢复封面、分类、标签、SEO、权限或发布计划。
- 手动保存携带 `version`；版本已变化返回 409，需要复制当前修改后刷新并人工合并。
- 服务端会检查未过期 `PostLock`，但当前没有完整的加锁、续期、释放管理流程，不能把它写成已交付的完整编辑锁。

**字数与阅读时长**

- 编辑器去围栏代码、图片和 Markdown 符号后，按中文字符 + 英文/数字词计数，`ceil(字数/400)` 分钟、至少 1 分钟，并在保存时写入 `readingTime`。
- API/导入未传时，服务端按 CJK 350 字/分钟 + 其他词 220 词/分钟估算，至少 1 分钟。因此不同来源可能略异，并非统一 300/200 口径。

### 6. 发布状态、调度、撤回与统一回收站

- `draft` 是草稿，`pending` 是待审核，`scheduled` 是定时，`published` 是发布，`withdrawn` 是独立撤回状态，**撤回不等于回草稿**。
- 基本编辑表单只列 `draft/published/scheduled`；editor 直接发布/定时会被服务端 403 拒绝。公开可见还需 `publishedAt` 已到、未删除且未到 `unpublishAt`。
- admin 可选择未来时间定时发布，浏览器把本地日期时间转 ISO，服务端再次校验未来时间；没有独立站点时区选择器。
- 调度由公开文章查询、文章 API、系列页等请求触发，同进程 15 秒节流、每类最多 100 条，并写通知/审计；**不是独立 cron**，完全无请求时不保证准点主动执行。
- `unpublishAt` 到期转 `withdrawn` 并通知作者；该字段只能经文章 API 设置，基本编辑器没有定时下线输入框。

**admin 统一回收站 `/admin/recycle`**

- 页面和 `/api/v1/recycle` 均仅 admin 可用，统一管理文章、评论、媒体、音乐、用户；五个页签显示数量，支持按类型搜索、分页（每页 20 条）、查看原状态/删除时间/保留截止。
- 支持单项和当前页批量恢复、彻底删除；API 每次最多 50 个 ID。操作逐项执行、逐项写 `recycle.restore` 或 `recycle.permanent` 审计，部分失败时成功项不回滚，并显示失败原因/是否可重试。

| 类型 | 恢复后的安全状态 |
|---|---|
| 文章 | `draft`，`reviewStatus=draft`，清空 `scheduledAt/unpublishAt`；Slug 冲突返回 409。 |
| 评论 | `pending` 待审核，不直接公开。 |
| 媒体 | 撤销软删除，重新加入媒体库。 |
| 音乐 | 恢复但 `enabled=false`，需人工启用。 |
| 用户 | 恢复但 `status=disabled`，需人工启用；用户名/邮箱冲突返回 409。 |

- 「保留截止」按 `deletedAt + 30 天` 计算，**只是到期提醒，不是 TTL**。到期记录仍在回收站，系统不会自动物理删除，也不会在列表请求中隐式清理；仍可恢复或由 admin 主动清理。
- 统一回收站彻底删除必须准确输入「彻底删除」，不可撤销且不会先自动备份。文章关联版本/附件/互动等会删除；评论子评论保留并转顶级；媒体会删除记录并尝试删除对应存储文件；音乐记录不会连带删除独立媒体文件。
- 不能彻底删除当前登录账号；目标用户仍关联文章或媒体时返回 409，必须先转移归属。
- `/admin/posts` 自己的回收站视图仍可恢复文章，其单篇彻底删除沿用「输入完整文章标题」确认，不要与统一回收站的确认文本混淆。
- 需要集中清理时，admin 可在 `/admin/danger` 输入 `DANGER` 执行「清空全部回收站」；这才是主动永久删除，仍需先备份，且媒体对象存储二进制不计入该数据库事务的同一步。

### 7. 阅读权限、版权与附件

| 可见性 | 当前行为 |
|---|---|
| `public`（默认） | 满足发布状态和时间条件即可阅读。 |
| `private` | 普通访客/用户按 404 处理，不进入公开列表。 |
| `login` | 需要有效 active 登录会话；登录不赋予管理端权限。 |
| `password` | 正文和附件需密码解锁；密码 bcrypt 哈希保存，解锁 Cookie 为 HttpOnly、2 小时有效；同一 IP+文章 15 分钟最多 8 次。 |

- 基本 PostEditor 没有 `visibility/accessPassword` 输入，上述按篇设置需文章 API。
- 文章 API 支持 `copyright=original/reprinted/authorized`，许可支持 `all-rights-reserved`、CC BY、CC BY-SA、CC BY-NC、CC BY-NC-SA、CC0 和 `sourceUrl`；默认原创 + 保留所有权利，前台会展示。基本编辑器未暴露这些字段。
- 附件 API 为 `POST/GET /api/v1/posts/:id/attachments`：支持 PDF、ZIP、DOCX、TXT、MD/Markdown、CSV、SRT、VTT，每篇最多 20 个，默认单附件 20MB（`MAX_ATTACHMENT_MB` 可改）。下载继承文章阅读权限并计数；本地 `/api/files` 附件直链也执行相同校验并禁用公开缓存，S3 当前 bucket 的附件由下载接口签发 120 秒签名 URL，受保护内容应使用私有桶。
- 当前 PostEditor **没有挂载附件上传界面**；删除接口为 `DELETE /api/v1/attachments/:id`，正文仍引用时返回 409，显式 `force=true` 才强制删除并软删除对应媒体记录。

### 8. 分类、系列专题与多作者审核

- `/admin/series` 是 admin 的系列管理界面，可维护标题、Slug、简介、封面、SEO 和排序；前台 `/series`、`/series/:slug` 按 `seriesOrder`、发布时间升序展示可见文章。
- 文章 API 有 `seriesId/seriesOrder`，但基本 PostEditor 没有系列字段；把文章加入系列目前需受权限保护的 API。仍有文章引用的系列删除会返回 409。
- 创建文章时 `authorId` 取当前用户；editor 列表只见自己的文章，编辑、删除、附件等均有作者归属校验。公开作者页为 `/authors/:id`。
- 提交审核需文章 API 设置 `status=pending`、`reviewStatus=pending`；基本编辑器没有「提交审核」按钮或 pending 选项。
- `/admin/review` 仅 admin，可检查全文、填写最多 2000 字意见，选择「通过并发布」或「驳回修改」；通过记录审核人/时间并发布，驳回回 `draft`。

### 9. 前台阅读、分享、图库与账号能力边界

- 文章页有 H2/H3 目录、阅读进度、14–21px 字号、亮暗主题、回顶、代码复制、图片灯箱、上一篇/下一篇和相关推荐。
- 支持复制链接、系统分享、Twitter、微博、QQ 空间；「微信 / 二维码」生成当前文章 SVG 分享二维码，可扫码/下载，地址优先取 `siteUrl` 的 origin，否则取当前请求 origin，并校验文章可读性。分享动作会经 `POST /api/v1/posts/:id/share` 按渠道写入 `ShareEvent`。
- 分享二维码与站点赞助码不是同一功能；赞助码见第 12 节。
- 公开 `/gallery` 与后台 `/admin/albums`、`/admin/photos` 是独立相册/照片功能，灯箱支持 Esc、左右键。`PostGallery` 已接通文章正文：用围栏代码块（语言 `gallery`）插入，前台按响应式网格渲染并支持灯箱，增删改排序走 `/api/v1/posts/:id/galleries`；但编辑器还没有图库管理面板，不能算完整的可视化图库后台。
- 登录用户可在文章底部「收藏这篇文章」收藏/取消收藏，并在「更多 → 我的星图（`/me`）」查看收藏与阅读历史；历史在登录阅读时自动记录（同一篇保留最近时间），支持单条删除与一键清空。收藏/历史接口要求登录（匿名 401），且只返回当前仍可读的文章。`ori-search-history` 仍是本机搜索关键词，与账号无关。
- `/archive` 是按年/月/日归档；另有只读写作日历 `/calendar`，按月网格展示每天发文数量与文章链接、支持月份切换。它不是可拖动排期的日历，也没有日历排期编辑器；计划通过文章字段、列表筛选和 `/admin/tasks` 任务结果管理。

### 10. Markdown 与外部平台导入

#### 10.1 简单 Markdown： `/admin/posts → 导入 MD`

- 支持 `.md/.markdown` 点选或拖拽，单次最多 20 个、单文件 2MB、**本批总计 20MB**，服务端复核数量、扩展名、单文件和总大小。
- frontmatter 只是文件开头 `---` 包裹的轻量 YAML 子集：标量、行内数组、块级列表、布尔和整数，**不是完整 YAML**。支持 `title`（必填）、`slug`、`date`、`tags`、`categories`、`cover`、`excerpt`、`seoTitle`、`seoDescription`、`pinned`、`draft`。
- `tags/categories` 可用数组或逗号字符串，只取第一个分类；标签/首个分类不存在可自动创建，最多取 30 个标签。封面和正文图片只保存地址，不下载/转存。
- `date` 校验后写入 `publishedAt`；定时时间来自界面的 `scheduledAt`。admin 可选草稿、直接发布或定时发布，定时必须晚于当前且不能与立即发布同时选择；`draft:true` 优先并强制草稿。editor 界面和服务端都只允许草稿，覆盖时也只能覆盖自己的文章。
- 冲突按未删除文章的 Slug 或标题判断：`skip` 跳过、`rename` 生成 `-2/-3…`、`overwrite` 覆盖并保留历史版本。标题和 Slug 分别命中不同文章时会拒绝不安全覆盖。
- **第一步「解析并预览」**：真实 `dryRun` 校验并显示将创建/覆盖/跳过/失败、标题、Slug、状态、摘要、正文片段、冲突、错误和警告，不写数据库。有失败项时不能确认；更改文件、状态、定时、冲突策略、分类或追加标签后需重新预览。
- **第二步「确认执行导入」**：正式请求 `atomic=true`，本批新建、覆盖、历史版本、重定向和自动创建的分类/标签在全批次事务中处理。**任一文件失败或事务异常，全部回滚，不再保留部分成功**；成功时才提交。
- 「下载 frontmatter 模板」调用 `GET /api/v1/posts/import/template`，是与当前解析器匹配的简单 MD 模板。

#### 10.2 外部平台： `/admin/posts → 外部平台导入`

- WordPress WXR、Hexo Markdown、Ghost JSON 分别支持 `.xml/.wxr`、`.md/.markdown`、`.json`；最多 10 个文件、单个 10MB、总计 20MB、单次最多 500 篇。
- 有 dryRun 解析预览、条目勾选、字段映射、冲突策略和失败项重试；预览不创建文章/分类/标签。文件、来源、映射或冲突策略改变后应重新预览。
- WordPress 只读取 `post_type=post`，忽略 page/attachment/menu/revision，并限制 DOCTYPE/ENTITY、节点数和嵌套。
- Hexo 一个文件一篇；Ghost 可读 HTML/Mobiledoc/Lexical/plaintext 及标签、封面、状态等，复杂 Lexical 卡片转换较基础，导入后需人工修正。
- 默认全部存为草稿；保留来源状态时，非公开来源或无效/已过期的 scheduled 会降级草稿。editor 不能通过导入发布/定时或覆盖他人文章。
- 外部平台正式写入同为 `atomic=true`：每次确认的勾选条目在同一事务中处理，任一条目失败则本次新建、覆盖、版本、重定向及自动创建标签/分类全部回滚；失败后可修正文件并仅重试失败 key，重试是新的独立事务。

常见失败包括空标题/正文、非法日期或定时时间、摘要/SEO 过长、字段或封面类型错误、文件过大/扩展名不符、恶意或非法 XML、Ghost 缺少 posts 数组、Slug/归属冲突和权限不足。MD 与外部平台预览失败均不写数据，正式导入任一失败全批回滚。重试前仍应核对冲突策略和覆盖目标，editor 不得覆盖他人文章。

### 11. 背景视频：上传、各屏裁剪、降级与恢复

入口为 `/admin/settings → 外观背景`；上传替换或恢复默认后，仍必须点击「保存全部设置」。

- 默认资源：`/videos/bg.mp4`、`/images/poster.jpg`、`/images/poster-mobile.jpg`；`backgroundEnabled=true`、移动播放关闭、尊重减少动画开启、`preload=none`、遮罩 0.74。
- 当前内置 MP4 为 H.264、720×1280、30fps、约 11.97 秒、1.55MiB；已无损移除始终静音的 AAC 音轨并保留 faststart，完整解码校验通过。竖屏素材在桌面会裁边，替换时仍应优先按展示端准备画面。
- 设置上传仅接受 MIME/扩展名匹配的 MP4/WebM，硬上限 200MB；浏览器元数据读取 10 秒超时，时长须 >0 且 ≤180 秒，宽 ≤4096、高 ≤2160，服务端另校验魔数/大小。
- 建议 H.264 MP4、1920×1080、24–30fps、8–30 秒、无音轨、尽量 15MB 内；这些是性能建议，不是额外硬限制。
- 视频/海报 fixed 全屏、`object-fit: cover`、`object-position: center 25%`，不拉伸但会裁边。没有桌面/超宽/平板各自独立视频或交互裁剪器，关键主体应放中央并实测纵向焦点。
- 宽度 ≤768px 且未允许移动播放时不创建视频，使用移动海报；海报在加载前、失败和降级时始终兜底。
- `saveData`、`2g/slow-2g`、Battery API 可用时未充电且电量 ≤20%、以及启用尊重 `prefers-reduced-motion` 时都降级海报。浏览器不支持对应 API 时，不能声称检测到了系统省电模式。
- 配置加载后通过 `requestIdleCallback`（无则 300ms）延迟创建/播放；视频 `muted/autoplay/loop/playsInline`，标签页隐藏暂停、回前台按状态恢复。
- 自动播放受阻显示「点击播放背景」；加载失败保留海报，桌面可「重试背景」。桌面控制条也可暂停/播放或永久关闭，偏好写 `ori-bg-video`。
- 背景性能已移除大面积毛玻璃/`backdrop-filter` 重绘，改用静态渐变遮罩；保留空闲时懒加载、后台暂停和移动端 poster 降级。
- 装饰视频 `aria-hidden`、始终静音，海报 alt 为空。SEO 主要由页面元信息承担；正文/导航在视频与海报两种状态都必须可读，减少动画不能只隐藏控件却继续播放。

### 12. 前台与站点配置

- `/admin/settings` 的非公开设置读写仅 admin，保存后清公开设置缓存。可维护站点信息、URL、Logo、外观、社交页脚、播放器、功能开关、SEO、维护模式、写作媒体和评论/注册策略。
- `NEXT_PUBLIC_SITE_URL`/站点 URL 影响 canonical、OG、RSS 和分享二维码绝对地址，生产必须使用真实 HTTPS 地址。
- 「前台内容」可启用通用支付/赞助二维码 `paymentQrImage` 和最多 40 字说明；已核实在 **`/support`** 展示，当前文章页没有渲染赞助码。支付由外部平台完成，本站不处理流水。
- 支持页还读取 `supportWechatQr/supportAlipayQr`，但设置表单只暴露通用码；独立键只能经 API 配置并自行上传/验收，不存在三个上传框。
- 维护模式需二次确认；公告、帮助入口和公开写作页开关只控制对应展示，不应被理解为任意路由都自动增加权限。
- QQ 第三方登录已完整实现（授权跳转 → 回调换 token → 取资料 → 自动建号/登录）；GitHub / Google / 微信仍只预留了配置字段，尚未交付回调路由，保存不等于已连通。QQ 配置与回调地址见「第三方登录（QQ）」。
- `autoExcerptLength`、Mermaid、PlantUML、代码行号/主题等设置字段不等于渲染已接入：自动摘要仍固定 240 字，Mermaid 仍按代码显示，代码行号/主题切换未接入实际 Markdown 渲染。

### 13. 权限矩阵

| 能力 | editor | admin | 普通 user / 游客 |
|---|---|---|---|
| 新建、编辑自己的文章、草稿、版本、导出、MD/外部导入 | 可以，受作者归属和发布权限限制 | 可以，可管理全部 | 不可以 |
| 发布、定时、撤回、置顶、审核、系列、Slug 重定向 | 不可以直接执行；可经 API 提交 pending | 可以 | 不可以 |
| 媒体、音乐、标签分类、评论、相册等日常内容 | 按对应资源与归属规则可用 | 可以 | 不可以 |
| 用户、非公开站点设置、审计、备份、任务 | 不可以，服务端 403 | 可以 | 不可以 |
| `/admin/recycle` 五类统一回收站、危险操作 | 不可以 | 可以 | 不可以 |
| 公开/受限阅读 | 按文章可见性和登录状态 | 管理权限走管理接口 | 按 `public/login/password/private` 规则 |

editor 批量软删除也只能自己的未发布文章，不能覆盖他人文章；彻底删除仅 admin。站点设置导航、页面和 settings API 均仅 admin 可用，菜单可见性不作为权限依据。游客进入管理页会跳登录，普通 user 回前台。

### 14. 统一错误与排查

成功响应 `code=0`；失败使用对应 HTTP 状态，并包含 `code`、中文 `message`、`data:null`、`timestamp`、`requestId`，Zod 错误可在 `details` 给字段路径。可用响应和 `x-request-id` 关联日志。

| 状态 | 常见原因与处理 |
|---|---|
| 400 | 字段、JSON、状态、关联或确认文本错误；按字段提示修正。 |
| 401 / 403 | 重新登录 / 角色、来源、作者归属或功能开关不满足；不要靠隐藏按钮绕过。 |
| 404 | 资源不存在，或当前读者无权看到该文章。 |
| 409 | Slug/名称唯一冲突、版本变化、未过期 PostLock、媒体/附件/系列仍被引用、回收站恢复冲突；先刷新、合并或解除引用。 |
| 413 / 415 | 文件或请求过大 / MIME、扩展名、魔数不符或类型不支持；SVG 禁止上传。 |
| 429 | 触发频率限制，可参考 `details.retryAfter` 等待。 |

保存失败先保留/导出当前内容，再检查网络、会话、版本冲突和日志。正文图片没有逐图自动重试，媒体库和导入结果有各自的失败重试。

### 15. 审计、备份与危险操作

- `/admin/logs` 仅 admin，可按用户/资源/操作/日期筛选，查看 IP、UA 和详情；CSV 导出脱敏，单次最多 10000 条。文章、导入、媒体、回收站恢复/彻底删除、设置、备份和危险操作均写相应审计。
- `/admin/backup` 仅 admin，可按模块导出文章、标签、分类、评论、音乐、设置、用户、友链、留言；不导出用户密码哈希和二进制媒体，上传目录/S3 与数据库必须另备。
- JSON 文件界面最大 20MB、正式请求最大 25MB；先 dryRun 校验模块、冲突和计划，预览凭证绑定 admin、文件和策略，15 分钟有效。正式导入需输入 `RESTORE`，支持 skip/overwrite，**单事务任一失败全部回滚**。简单 MD、外部平台和 JSON 备份均使用各自的全批次事务，但文件格式、预览凭证和冲突选项不要混用。
- 命令行：`node scripts/backup.mjs`；`node scripts/restore.mjs <backup-file.json> --validate` 先校验，`--apply` 才执行。生产 PostgreSQL 另建议 `pg_dump` 和隔离恢复演练。
- `/admin/danger` 全部要求 admin + 输入 `DANGER`，并写 TaskRun/审计：清缓存、刷新搜索缓存/统计、重置内置设置、按时间永久清日志、清空五类回收站、恢复全部内置设置并删自定义设置。
- 危险页不会先自动备份。回收站 30 天只提醒；统一回收站逐项/批量彻底删除与危险页集中清理都是主动操作，不存在到期自动物理删除。

### 16. 性能、安全、移动端与可访问性验收

- 以下是**建议验收目标，不是已实测结论**：生产首页 LCP <2.5s、公开 API p95 <500ms、Lighthouse 四项 ≥90。记录设备、网络、构建版本和视频大小，不把目标写成已达标。
- 检查图片懒加载、视频空闲加载/后台暂停、静态渐变遮罩、慢请求和分页；在视频 404、自动播放禁止、后台标签切换、saveData/2g、低电量（API 可用时）下测试。
- 写请求有同源/角色检查，输入经 Zod，数据库使用 Prisma 参数化；上传检查 MIME/扩展名/魔数/路径，禁 SVG，Markdown 不启用原始 HTML，外链带安全 rel。
- 文章列表/正文 API、Slug 重定向、RSS 和分页 Sitemap 不使用公开缓存，避免撤回或改为私密后继续返回旧内容；无需登录的公开媒体仍使用长期 immutable 缓存。
- 密码使用 bcrypt，JWT 使用 HttpOnly/SameSite，生产 Secure；`AUTH_SECRET`、数据库、S3/OAuth 密钥只放环境或密钥管理，不写入文章、备份或日志。外部导入和分析脚本也必须来自可信来源。
- 在 390/768/1280px、横屏、200% 缩放和亮暗主题下检查编辑器、表格、代码、目录、弹窗、灯箱与固定播放器；正文表格/代码允许横向滚动，控件不能遮挡内容。
- 纯键盘验收导航、编辑、表单、弹窗和灯箱，检查可见焦点、label/aria、status/alert、图片 alt、语义标题与文字对比。相册 Esc 关闭、左右键切换。WCAG AA 是验收目标，不是自动认证。

### 17. 发布与交付检查清单

- [ ] 标题/正文非空，Slug 唯一；改 Slug 后已发布文章的旧链接 301 符合预期。
- [ ] 摘要、封面、可选分类、已有标签和 SEO 回退正确；正文图片有描述性 alt。
- [ ] 标题、列表、表格、脚注、代码、公式在真实前台渲染；没有把 Mermaid 源码块当已生成图形。
- [ ] 知道分栏与前台差异；公开、login、password、private 分别用正确账号验证。
- [ ] 本地草稿恢复可用；已有 draft 才会 5 秒服务端 autosave；版本能恢复且知道没有 diff；409 能人工合并。
- [ ] editor 不能发布或操作他人内容；审核、系列、版权、阅读权限、附件的 API/界面边界已核对。
- [ ] 定时发布为未来时间且有请求触发调度；API 设置的定时下线到期为 withdrawn。
- [ ] 五类回收站恢复状态正确；30 天到期只提醒且未自动删除；彻底删除前已备份并使用对应确认文本。
- [ ] 简单 MD 不超过 20 文件/单 2MB/总 20MB，先解析预览再确认；admin 发布/定时与 editor 仅草稿、仅覆盖自己文章的权限正确；任一失败全批回滚。
- [ ] 外部导入不超过 10 文件/单 10MB/总 20MB/500 篇，dryRun 后勾选，冲突策略明确，本次勾选条目任一失败全部回滚。
- [ ] 背景上传后已保存全部设置；桌面/超宽/平板/手机无拉伸，移动/弱网/低电/减少动画海报正确，后台暂停和失败恢复可用。
- [ ] 赞助码在 `/support` 实测，分享二维码指向正式域名；附件下载继承阅读权限。
- [ ] 登录后文章「收藏」可开/关，`/me` 收藏与阅读历史分页正常，历史可单条删除/清空，匿名调用收藏/历史接口返回 401。
- [ ] 审计可检索/导出，JSON + 数据库 + 媒体已完整备份并做隔离恢复；危险操作有二次确认。
- [ ] 未把 PostGallery 渲染/语法当完整可视化图库后台（仍缺编辑器管理面板）；未把 `/calendar` 只读视图当可拖动排期日历；未把 OAuth 配置当已连通；未把 Lighthouse/WCAG 目标当实测认证。

### 18. 常见问题

- **为什么草稿看不到？** `draft/pending/scheduled/withdrawn`、回收站及未到发布时间的内容都不对普通读者公开。
- **Slug 改后旧链接一定 301 吗？** 更新会写重定向，但中间件仅对已发布、已到发布时间、未下线、未删除且非 private 的目标执行 301；查询不缓存，草稿/回收站/私密目标不跳转。
- **自动保存为什么没有新版本？** 已有 draft 的 5 秒 autosave 特意不生成版本；新文章只有 800ms 本地草稿，手动非 autosave 更新才递增。
- **版本历史有 diff 吗？** 有行级 diff：展开版本后点「对比当前」，绿色 + 为新增、红色 - 为删除并显示增删行数；不支持字符级高亮或任意两版互比，版本冲突仍需人工合并。
- **为什么 Mermaid 没有图？** 当前没有 Mermaid 渲染器，配置字段不会把代码块变成图。
- **编辑器为什么没有附件、系列、权限或版权字段？** 这些能力部分在 API/独立管理页/前台，基本 PostEditor 未暴露全部字段，不要寻找不存在的按钮。
- **能收藏文章或看阅读历史吗？** 可以：登录后文章底部「收藏这篇文章」，在「更多 → 我的星图（`/me`）」切换收藏与阅读历史；历史自动记录，可单条删除或清空，仅显示当前可读文章。
- **导入失败会全部回滚吗？** 会。简单 MD、外部平台每次确认的选区及后台 JSON 备份正式导入均为 `atomic=true`：任一失败则本批文章、覆盖版本、重定向和自动创建的分类/标签全部回滚；失败项重试属于新的独立事务。
- **回收站满 30 天会自动彻底删除吗？** 不会，保留截止只提醒。admin 可在 `/admin/recycle` 输入「彻底删除」主动清理，或在 `/admin/danger` 输入 `DANGER` 集中清理。
- **手机为什么只显示海报？** 默认禁止移动端视频；即使允许，省流/2g、低电未充电、减少动画仍会降级，这是预期行为。
- **定时发布没有准点发生？** 检查未来时间、状态、日志和 `/admin/tasks`；调度由请求触发且 15 秒节流，不是独立 cron。
- **支付二维码在哪里？** 通用 `paymentQrImage` 在 `/support`；文章「微信 / 二维码」是另一套文章分享码。

许可证：MIT。Ori 视频及音轨为用户提供的本地素材，其权利仍归原权利人；示例文字可用于本项目。
