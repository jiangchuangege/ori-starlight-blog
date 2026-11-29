# 星屿日志（Ori Starlight）· 完整架构与搭建运维文档

> 版本：v1.0.0  
> 代码位置：项目根目录  
> 线上地址：`https://你的域名`  
> 文档范围：整体架构、模块原理、数据模型、多数据库/缓存/对象存储机制、从零搭建教程、部署流程、备份恢复、故障排查

> 关于图中的图表：本文所有架构图使用 Mermaid 语法。用 Typora、Obsidian、GitHub、VS Code（安装 Markdown Preview Mermaid Support 插件）打开即可渲染成图；用普通记事本打开会看到源码。

---

## 目录

1. [项目概览](#1-项目概览)
2. [总体架构](#2-总体架构)
3. [目录结构](#3-目录结构)
4. [技术栈与选型理由](#4-技术栈与选型理由)
5. [数据库设计](#5-数据库设计)
6. [数据访问层与业务层](#6-数据访问层与业务层)
7. [缓存与 Redis 架构](#7-缓存与-redis-架构)
8. [认证与权限](#8-认证与权限)
9. [文件存储（本地 / S3 兼容）](#9-文件存储本地--s3-兼容)
10. [内容能力（发布/版本/导入/渲染）](#10-内容能力发布版本导入渲染)
11. [前端与视觉实现](#11-前端与视觉实现)
12. [安全与合规](#12-安全与合规)
13. [构建与运行机制](#13-构建与运行机制)
14. [从零搭建完整教程](#14-从零搭建完整教程)
15. [部署到线上](#15-部署到线上)
16. [备份与恢复体系](#16-备份与恢复体系)
17. [运维手册与故障排查](#17-运维手册与故障排查)
18. [已知限制与优化建议](#18-已知限制与优化建议)
19. [附录](#19-附录)

---

## 1. 项目概览

星屿日志是一个**面向生产的二次元风格个人博客系统**：前台是沉浸式视觉站点（背景视频、萤火虫粒子、音乐播放器、亮/暗主题），后台是完整的 CMS（文章、版本历史、审核、评论、媒体、图库、音乐、友链、订阅、审计、备份、回收站、多角色权限）。

它不是「静态站 + Markdown 文件」，而是**数据库驱动的动态应用**：所有内容存在关系型数据库，媒体存在本地磁盘或对象存储，热点数据放在 Redis，页面在请求时服务端渲染。

### 1.1 核心特性

| 能力 | 说明 |
| --- | --- |
| 多数据库 | 同一份业务代码，按 `DATABASE_URL` 自动切 SQLite / PostgreSQL / MySQL |
| 可选 Redis | 配置即启用共享缓存、分布式限流、调度器分布式锁；未配置自动降级内存实现 |
| 对象存储 | 本地磁盘或任意 S3 兼容服务（AWS S3 / Cloudflare R2 / 腾讯云 COS / MinIO） |
| 内容体系 | 文章、分类、标签、系列、图库、附件、版本历史、软删除回收站、定时发布/下线 |
| 导入导出 | Markdown 批量导入（含模板）、外部站点导入（HTML 解析）、单篇导出 MD |
| 互动 | 评论（含审核/规则/投票/举报）、点赞、收藏、阅读历史、分享二维码、浏览量统计 |
| 账号 | JWT 会话 + 三角色（admin / editor / user）、会话缓存、编辑锁 |
| 视觉 | 暗色默认、亮色粉色纸感主题、背景视频/海报、移动端适配、音乐跨路由不断播 |
| 运维 | 健康检查、审计日志、数据备份/恢复、Windows + 服务器双层定时备份 |

### 1.2 规模数据（当前代码）

- 页面路由：`src/app` 下 35 个业务目录（含 admin）
- API 路由：**59 个** `route.ts`
- 数据模型：**38 个** Prisma model
- 前台组件：37 个文件（`src/components`，含少量工具模块）+ 管理端组件（`src/components/admin`）
- 服务端库：25 个模块（`src/lib`）

---

## 2. 总体架构

### 2.1 分层架构图

```mermaid
graph TB
    subgraph c1["客户端"]
        B1["浏览器 / 移动端"]
        B2["PWA / Service Worker"]
    end

    subgraph c2["接入层"]
        M["Next.js Middleware：资产重定向、文章 301、admin 守卫"]
    end

    subgraph c3["应用层：Next.js 15 App Router，请求时渲染"]
        RSC["Server Components：页面 / 布局 / SEO"]
        API["Route Handlers：/api/v1 共 59 个端点"]
        ACT["Client Components：编辑器 / 播放器 / 交互"]
    end

    subgraph c4["业务层 src/lib"]
        POSTS["posts / taxonomy：内容与分类"]
        SEC["auth / security / post-access：认证与访问控制"]
        CACHE["cache / redis：缓存抽象"]
        STORE["storage：本地或 S3"]
        SCHED["scheduler：定时发布与下线"]
        SET["settings / seo / sitemap"]
        AU["audit / backup"]
    end

    subgraph c5["数据层"]
        DB[("关系型数据库 SQLite / PostgreSQL / MySQL")]
        RD[("Redis（可选）")]
        OS[("对象存储 COS / S3 / 本地磁盘")]
        MEM["进程内内存缓存"]
    end

    B1 --> M
    M --> RSC
    B1 --> API
    RSC --> POSTS
    RSC --> SET
    ACT --> API
    API --> POSTS
    API --> SEC
    API --> STORE
    API --> AU
    POSTS --> DB
    SEC --> DB
    SET --> CACHE
    SEC --> CACHE
    SCHED --> CACHE
    CACHE --> RD
    CACHE -.->|"Redis 不可用时降级"| MEM
    STORE --> OS
    AU --> DB
```

**要点**

- 全站 `force-dynamic`：根布局声明 `export const dynamic = "force-dynamic"`，所有页面在请求时渲染。原因是**构建沙箱无法访问外部数据库**，任何预渲染都会因连不上库而构建失败。
- 前台页面直接读库（Server Component），后台交互走 `/api/v1/**`；两端共用 `src/lib` 的业务函数，避免逻辑重复。
- 所有外部依赖（DB / Redis / 对象存储）都是**可替换、可缺失**的：缺 Redis 自动降级内存，缺 S3 用本地磁盘，缺外部库用 SQLite。

### 2.2 一次页面请求的生命周期

```mermaid
sequenceDiagram
    participant U as 浏览器
    participant MW as Middleware
    participant L as RootLayout
    participant P as 页面组件
    participant C as cache.ts
    participant R as Redis
    participant D as 数据库

    U->>MW: GET 首页
    MW->>MW: 生成 request-id，静态资源重定向，admin 守卫
    MW->>L: 转发请求
    L->>L: 注入主题脚本，默认暗色防闪烁
    L->>C: getPublicSettings
    C->>R: GET settings:public
    alt 命中缓存
        R-->>C: 返回 JSON，TTL 300 秒
    else 未命中
        C->>D: 查询 isPublic 的设置
        D-->>C: 返回配置行
        C->>R: SET settings:public EX 300
    end
    L->>P: 渲染页面
    P->>D: 查询文章、分类、音乐
    P-->>U: 返回 HTML 与 RSC Payload
    U->>U: 客户端水合：主题、播放器、背景、粒子
```

### 2.3 部署拓扑

```mermaid
graph LR
    U["用户浏览器"] -->|"HTTPS"| EDGE["平台接入层：站点域名"]
    EDGE -->|"assets 版本目录"| ASSET["版本化媒体挂载：图片 / 视频 / 音乐 / 图标"]
    EDGE -->|"其余请求"| APP["Next.js standalone 容器：node server.js 监听 8000"]
    APP -->|"Prisma"| MYSQL[("腾讯云 MySQL ori_blog")]
    APP -->|"ioredis"| REDIS[("腾讯云 Redis db3")]
    APP -->|"S3 API"| COS[("腾讯云 COS 桶：公有读私有写")]
    APP -->|"本地文件接口"| LOCAL["本地磁盘（未启用 S3 时）"]
    MYSQL -.->|"每日 03:30 备份"| BK["服务器 /home/admin/backups"]
    BK -.->|"每天 09:00 增量拉取"| WIN["Windows 计划任务：G 盘数据备份目录"]
```

---

## 3. 目录结构

```
temp_20261129_01/
├── prisma/
│   ├── schema.prisma              # SQLite（本地开发默认）
│   ├── schema.postgresql.prisma   # PostgreSQL
│   ├── schema.mysql.prisma        # MySQL（线上使用，含 @db.LongText / @db.VarChar）
│   ├── migrations/                # PostgreSQL 迁移历史
│   ├── seed.ts                    # 初始化：管理员、分类、标签、示例文章、设置
│   ├── blog.db                    # 本地 SQLite 数据文件
│   └── runtime-schema.sql         # 构建期生成的 DDL（运行时建表用）
│
├── scripts/
│   ├── select-schema.mjs          # 按 DATABASE_URL / DB_PROVIDER 选 schema
│   ├── generate-client.mjs        # 生成对应 provider 的 Prisma Client
│   ├── ensure-db.mjs              # 启动时同步表结构（三种 provider 分派）
│   ├── runtime-migrate.cjs        # SQLite 运行时增量迁移
│   ├── backup.mjs                 # 逻辑备份（全表 JSON 快照）
│   ├── restore.mjs                # 从 JSON 快照恢复
│   ├── seed-admin.mjs             # 仅创建/重置管理员
│   ├── backup-mysql.sh            # MySQL 每日 mysqldump 备份（服务器 cron 用）
│   └── sync-server-backup.ps1     # Windows 每日拉取服务器备份到 G 盘
│
├── src/
│   ├── middleware.ts              # 资产前缀重定向 / 文章旧 slug 301 / admin 守卫
│   ├── app/
│   │   ├── layout.tsx             # 根布局：主题脚本、SEO、Provider 组合
│   │   ├── globals.css            # 设计令牌、玻璃拟态、Markdown 排版、亮色覆盖
│   │   ├── admin/                 # 登录页 + (dashboard) 后台全部页面
│   │   ├── api/                   # /api/files/*、/api/v1/**（59 个端点）
│   │   ├── posts/[slug]/          # 文章详情
│   │   ├── archive/ categories/ tags/ series/ timeline/   # 归档与分类浏览
│   │   ├── gallery/ library/ projects/ links/ guestbook/  # 相册/书架/项目/友链/留言
│   │   ├── music/ search/ stats/ calendar/ recommend/     # 电台/搜索/统计/日历/推荐
│   │   ├── about/ about-writing/ me/ notifications/       # 关于/写作指南/个人中心/通知
│   │   ├── subscribe/ support/ privacy/ terms/ login/     # 订阅/赞赏/协议/登录
│   │   ├── rss.xml/ atom.xml/ sitemap*/ manifest.webmanifest
│   │   └── offline/ maintenance/                          # 离线页 / 维护页
│   ├── components/                # 37 个前台组件 + admin/ 管理端组件
│   └── lib/                       # 25 个服务端/共享模块
│
├── build.sh / run.sh              # 平台构建与启动脚本
├── Dockerfile / docker-compose.yml
├── next.config.ts                 # 安全响应头、standalone、图片、缓存头
├── .env / .env.example            # 环境变量（.env 不入库）
└── tests/                         # vitest 单测 + smoke + playwright
```

---

## 4. 技术栈与选型理由

| 层 | 技术 | 版本 | 为什么选它 |
| --- | --- | --- | --- |
| 框架 | Next.js（App Router） | 15.5.29 | 同仓库承载 SSR 页面与 API；standalone 产物便于容器部署 |
| UI | React | 19.1.10 | Server Components 减少客户端 JS，交互组件按需水合 |
| 样式 | Tailwind CSS | 3.4.17 | 设计令牌 + 原子类，亮暗两套主题可通过 CSS 变量整体翻转 |
| ORM | Prisma | 6.19.0 | 类型安全、多 provider、迁移工具链完整 |
| 校验 | Zod | 4.6.7 | API 入参统一 schema 校验，错误自动 400 |
| 缓存 | ioredis | ^5.4.1 | 支持 Lua 脚本、`SET NX EX`、单例连接；未配置时完全降级 |
| 存储 | @aws-sdk/client-s3 | 3.1179.0 | S3 协议兼容 COS / R2 / MinIO，一套代码多家可用 |
| 认证 | jose（JWT）+ bcryptjs | 5.10.0 / 3.0.2 | 无状态会话 + `httpOnly` Cookie；密码 12 轮 bcrypt |
| Markdown | react-markdown + remark/rehype | 10.1.0 | GFM、数学公式（KaTeX）、代码高亮（highlight.js） |
| 动效 | framer-motion | 12.43.0 | 播放器展开、图片预览等轻量动效 |
| 图标 | lucide-react | 0.468.0 | 体积小、风格统一 |
| 图片 | sharp | 0.35.6 | 上传压缩/转码、尺寸派生 |
| 测试 | vitest / Playwright | 4.1.12 / 1.65.1 | 单测 + 浏览器端到端 |

Node 版本约束：`>=20.9.0 <25`。

---

## 5. 数据库设计

### 5.1 多 provider 机制（核心设计）

同一份业务代码要同时支持 SQLite / PostgreSQL / MySQL，靠的是**三份 schema + 构建期选择**：

```mermaid
flowchart TD
    A["读取 DATABASE_URL 或 DB_PROVIDER"] --> B{"按前缀判断"}
    B -->|"file: 开头"| C["schema.prisma（SQLite）"]
    B -->|"postgresql 开头"| D["schema.postgresql.prisma"]
    B -->|"mysql 开头"| E["schema.mysql.prisma"]
    B -->|"显式 DB_PROVIDER"| F["按指定值选择"]
    C --> G["prisma generate 生成对应客户端"]
    D --> G
    E --> G
    F --> G
    G --> H["next build"]
    H --> I["migrate diff 生成 runtime-schema.sql"]
    I --> J["运行时 ensure-db 建表"]
```

关键文件：

- `scripts/select-schema.mjs`：只负责「选 schema / 输出 provider」，业务代码无感知。
- `scripts/generate-client.mjs`：`dev` 与 `build` 的前置步骤，保证 Prisma Client 与当前 provider 匹配。
- `scripts/ensure-db.mjs`：启动时同步表结构。

**必须知道的约束**：Prisma Client 在 `generate` 时就把 provider 编译进引擎了，所以**切换数据库必须重新构建/重新生成客户端**，不能只改 `DATABASE_URL` 就跑。

### 5.2 三份 schema 的真实差异

| 项目 | SQLite | PostgreSQL | MySQL |
| --- | --- | --- | --- |
| provider | `sqlite` | `postgresql` | `mysql` |
| 长文本字段 | `String` | `String` | `@db.LongText`（73 处） |
| 带默认值的长文本 | `String` | `String` | `@db.VarChar(768)`（31 处，MySQL 的 TEXT 不允许默认值） |
| 索引/FK/`@@id` 字段 | `String` | `String` | 保留默认 `VARCHAR(191)`（TEXT 不能参与索引） |
| binaryTargets | — | — | `native` + `debian-openssl-1.1.x` + `debian-openssl-3.0.x`（容器兼容） |

踩过的坑：MySQL 默认 `String` → `VARCHAR(191)`，正文过长报 `ER_DATA_TOO_LONG`；把正文改 `LongText` 后又报 `BLOB/TEXT column used in key specification`（外键字段不能是 TEXT），所以外键/索引字段必须保持 VARCHAR。

### 5.3 核心实体关系图

```mermaid
erDiagram
    User ||--o{ Post : writes
    User ||--o{ Comment : posts
    User ||--o{ Media : uploads
    Category ||--o{ Post : groups
    Series ||--o{ Post : contains
    Post ||--o{ PostVersion : versions
    Post ||--o{ PostTag : tagged
    Tag ||--o{ PostTag : belongs
    Post ||--o{ Comment : receives
    Post ||--o{ Attachment : attaches
    Post ||--o{ PostGallery : galleries
    Post ||--o{ Favorite : favorited
    Post ||--o{ ReadingHistory : read
    Post ||--|| PostAccess : password
    Post ||--o| PostLock : lock
    PostRedirect }o--|| Post : redirects

    Post {
        string id PK
        string title
        string slug UK
        string content
        string excerpt
        string cover
        string status
        datetime publishedAt
        datetime scheduledAt
        datetime unpublishAt
        string visibility
        string reviewStatus
        int version
        boolean pinned
        int readingTime
        string categoryId FK
        string seriesId FK
        string authorId FK
        datetime deletedAt
    }
    User {
        string id PK
        string username UK
        string email UK
        string passwordHash
        string role
        string status
        datetime lastLoginAt
    }
    Setting {
        string key PK
        string value
        string group
        boolean isPublic
    }
    Media {
        string id PK
        string key
        string url
        string mimeType
        int size
        string checksum
        string uploadedById FK
    }
```

### 5.4 38 张表清单

| 分组 | 表 | 用途 |
| --- | --- | --- |
| 账号 | `User` | 用户/管理员，bcrypt 密码、角色、状态 |
| 账号 | `AuditLog` | 审计日志（登录、发布、删除、设置变更） |
| 内容 | `Post` | 文章主体（正文、状态、可见性、审核、版本号、软删除） |
| 内容 | `PostVersion` | 每次保存的快照，支持对比与恢复 |
| 内容 | `PostTag` | 文章-标签多对多 |
| 内容 | `Tag` / `Category` / `Series` | 标签 / 分类 / 系列 |
| 内容 | `PostRedirect` | 修改 slug 后的旧链接 301 映射 |
| 内容 | `PostAccess` | 密码文章的 bcrypt 密码 |
| 内容 | `PostLock` | 编辑锁（防多端覆盖） |
| 内容 | `PostGallery` | 文章内嵌图库（JSON 图片列表） |
| 内容 | `Attachment` | 文章附件 |
| 互动 | `Comment` / `CommentVote` / `CommentRule` / `CommentListEntry` | 评论、点赞、黑名单规则、展示名单 |
| 互动 | `PostLike` / `Favorite` / `ReadingHistory` / `ShareEvent` | 点赞、收藏、阅读历史、分享追踪 |
| 互动 | `Report` | 举报 |
| 互动 | `Notification` | 站内通知 |
| 媒体 | `Media` | 上传文件元数据（local 或 S3 key） |
| 媒体 | `Music` | 电台曲目（封面、音频、歌词、播放量） |
| 站点 | `Setting` | 键值配置（分组 + 是否公开，`isPublic` 决定是否进入公共缓存） |
| 站点 | `FriendLink` / `GuestMessage` | 友链 / 留言板 |
| 站点 | `Album` / `Photo` | 相册与照片 |
| 站点 | `TimelineEvent` / `Project` / `LibraryItem` / `Recommendation` | 时间线 / 项目 / 书架 / 推荐 |
| 站点 | `Subscriber` | 邮件订阅 |
| 站点 | `SearchQuery` / `VisitEvent` | 搜索词统计 / 访问事件 |
| 运维 | `TaskRun` | 调度任务执行记录 |

### 5.5 索引与约束要点

- `Post.slug`、`User.username`、`User.email`、`Setting.key` 唯一。
- `PostVersion` 唯一键 `(postId, version)`，保留最近 100 个版本（超出自动清理）。
- `PostTag` 复合主键 `(postId, tagId)`。
- `Post` 上 `status + publishedAt`、`deletedAt`、`scheduledAt`、`unpublishAt` 用于列表与调度查询。
- 软删除：`Post.deletedAt` 非空即进回收站，列表默认过滤。

---

## 6. 数据访问层与业务层

### 6.1 Prisma 单例

`src/lib/db.ts`：开发环境把实例挂到 `globalThis`，避免 hot reload 反复建连接池；生产环境每个进程一个实例。

### 6.2 统一 API 约定

`src/lib/api.ts` 定义所有接口的响应包：

```json
{
  "code": 0,
  "message": "success",
  "data": { },
  "pagination": { "page": 1, "pageSize": 20, "total": 6, "totalPages": 1 },
  "timestamp": "2026-11-29T15:00:00.000Z",
  "requestId": "uuid"
}
```

- 成功：`code=0`；失败：`code=HTTP 状态码`，并带 `requestId` 便于排查。
- `handleApi()` 统一 try/catch，做错误映射：

| 异常 | HTTP | 文案 |
| --- | --- | --- |
| `ApiError` | 自带 | 自带 |
| `ZodError` | 400 | 提交的数据不符合要求（附字段级 issues） |
| Prisma `P2002` | 409 | 唯一标识或名称已存在 |
| Prisma `P2025` | 404 | 请求的记录不存在 |
| Prisma `P2003` | 400 | 关联数据无效或仍被其他内容使用 |
| `SyntaxError` | 400 | JSON 格式不正确 |
| 其他 | 500 | 服务器暂时无法处理请求（并打印堆栈） |

- 分页参数统一走 `getPagination()`：`page` 最小 1，`pageSize` 上限 100。
- 请求体读取 `readJson()` 限制 2MB，超限 413。
- 客户端 IP 取 `x-forwarded-for` 首段，截断 100 字符。

### 6.3 内容核心逻辑

`src/lib/posts.ts`：

- `findPost(identifier)`：`id` 或 `slug` 均可查，过滤软删除。
- `createPost()`：生成 slug、摘要（可配置长度 80–600，默认 240）、阅读时长、初始版本 v1、密码访问记录、标签关联。
- `updatePost()`：**版本号乐观锁**（`input.version !== existing.version` 且非自动保存 → 409）、编辑锁校验、发布权限校验、摘要与阅读时长重算、标签全量替换并同步计数、写新版本、清理 100 版以前的历史、slug 变更时写 301 映射。
- `syncTagCounts()`：重算标签文章数。
- 权限：`editor` 只能编辑自己的文章且不能直接发布（需提交审核）；`user` 不能管理文章。

> 真实修复记录：`updatePost` 里原先对「访问密码」关系无条件下发 `access: { delete: true }`，当文章没有密码记录时 Prisma 抛 `P2025`（前端显示「请求的记录不存在」）。现在先查存在性，只有存在才删除。

### 6.4 其它业务模块

| 模块 | 职责 |
| --- | --- |
| `taxonomy.ts` | 分类/标签/系列的增删改查与重名处理 |
| `settings.ts` | 设置读写、分组推理、公共设置 5 分钟缓存、写后失效 |
| `audit.ts` | 审计日志写入（敏感字段脱敏、detail 截断 30KB） |
| `post-access.ts` / `post-visibility.ts` | 密码文章校验缓存、可见性（public/login/password/private）判定 |
| `scheduler.ts` | 定时发布/下线、过期编辑锁清理、分布式锁、`TaskRun` 记录 |
| `seo.ts` / `sitemap.ts` | 元信息、RSS/Atom/Sitemap 生成 |
| `md-import.ts` | Markdown 批量导入解析（front-matter、标签、分类、摘要） |
| `external-import*.ts` | 外部站点导入：抓取 → HTML 解析 → 字段映射 → 预览 → 落库 |
| `media-references.ts` | 扫描正文/设置中被引用的媒体，判断是否可删除 |
| `backup.ts` | 逻辑备份/恢复（全表 JSON） |

---

## 7. 缓存与 Redis 架构

### 7.1 设计目标

1. **可选**：没有 Redis 的部署照样跑（单实例场景）。
2. **无感降级**：Redis 出错时立刻回退内存，不抛错给用户。
3. **多实例安全**：有 Redis 时，限流与调度锁是全局的，不会多实例重复发布。

### 7.2 连接状态机

`src/lib/redis.ts`：

```mermaid
stateDiagram-v2
    state "未配置" as idle
    state "待连接" as wait
    state "连接中" as connecting
    state "可用" as ready
    state "冷却 30 秒" as cooldown

    [*] --> idle: 没有 REDIS_URL
    [*] --> wait: 已配置
    wait --> connecting: redisReady 调用 connect
    connecting --> ready: 收到 ready 事件
    connecting --> cooldown: 连接失败或 1.6 秒超时
    ready --> cooldown: 运行中报错
    cooldown --> wait: 30 秒后重试
    idle --> [*]: 全部走内存实现
```

要点：

- 全进程**只有一个** ioredis 实例，禁止在别处 `new Redis()`。
- `lazyConnect: true` + `enableOfflineQueue: false` + `maxRetriesPerRequest: 1`：宁可快速失败，也不排队拖慢请求。
- ioredis 在「正在连接」时再调 `connect()` 会抛 `Redis is already connecting/connected`，所以 `redisReady()` 按 `client.status` 分派：`ready` 直接用，`wait/end/close` 才 `connect()`，其他状态等 `ready` 事件。
- 任意错误 → 30 秒冷却期（`disableRedis()`），期间直接返回 null，不产生额外延迟。

### 7.3 统一缓存抽象

`src/lib/cache.ts` 提供：`cacheGet / cacheSet / cacheDel / cacheGetJson / cacheSetJson / cacheIncr / cachePttl / cacheLock / cacheUnlock`。

```mermaid
flowchart TD
    A["业务调用 cacheGet 或 cacheSet"] --> B{"REDIS_URL 是否已配置"}
    B -->|"否"| M["内存 TTL Map"]
    B -->|"是"| C{"redisReady 是否可用"}
    C -->|"否"| M
    C -->|"是"| D["执行 Redis 命令"]
    D -->|"成功"| E["返回结果"]
    D -->|"异常"| F["disableRedis 冷却 30 秒"]
    F --> M
    M --> G["返回内存结果"]
```

内存实现细节：TTL Map，每 60 秒清理过期键，最多 5000 条（超出按插入顺序淘汰）。

### 7.4 Redis 键位表（线上数据库 db3）

| 键 | 类型 | TTL | 说明 |
| --- | --- | --- | --- |
| `settings:public` | string(JSON) | 300s | 公开设置快照，后台改设置立即 delete |
| `session-user:<userId>` | string(JSON) | 20s | 会话用户信息（避免每请求查库），改密码/禁用/删除时失效 |
| `rl:<scope>:<ip>[:<account>]` | string | 60–900s | 限流计数（Lua 原子 `INCR`+首次 `EXPIRE`） |
| `lock:post-scheduler` | string(token) | 120s | 调度器分布式锁（`SET NX EX`） |

> 排查提示：`redis-cli -n 3` 才是应用数据；`keys *` 常常是空的，因为 TTL 只有几十秒到 5 分钟。持久化数据在 MySQL，Redis 只是加速层。

### 7.5 分布式限流与锁

- 限流：`cacheIncr()` 用单条 Lua 脚本保证原子性，返回计数后用 `PTTL` 计算剩余重置时间；Redis 不可用时用进程内滑动窗口兜底。
- 锁：`cacheLock(key, ttl)` 返回 `null`（Redis 不可用）/ `""`（已被占用）/ `token`（成功）。解锁时校验 token，避免误删别人的锁。
- 调度器：`runDuePostTasks()` 15 秒节流 + 120 秒锁；只有拿到锁的实例执行发布/下线，并把结果写入 `TaskRun`。

---

## 8. 认证与权限

### 8.1 会话机制

- 登录成功 → `jose` 签发 HS256 JWT：`sub=userId`、`role`、`status`、`iss=ori-starlight`、`aud=ori-starlight-admin`，有效期 30 天（勾选记住我）或 1 天。
- 写入 `ori_session` Cookie：`httpOnly` + `sameSite=lax` + 生产环境 `secure`。
- `getSession()`：先验签，再查 20 秒缓存，再查库确认用户仍 `active` 且未被软删除。
- **失效策略**：改密码、改角色、删除/禁用用户、回收站操作时调用 `invalidateSessionUser(id)` 清缓存，使权限变更 20 秒内生效（通常立即）。
- 生产环境强制要求 `AUTH_SECRET` 长度 ≥ 32，否则启动即报错。

### 8.2 三层校验

| 层 | 位置 | 作用 |
| --- | --- | --- |
| Middleware | `src/middleware.ts` | `/admin/**`（除登录页）验 JWT，未登录 302 到 `/admin/login?next=...` 并清 Cookie |
| 页面 | `src/app/admin/(dashboard)/layout.tsx` | 服务端再次 `getSession()`，非 admin/editor 重定向 |
| API | `requireRole()` / `requireUser()` | 每个写接口独立鉴权，`editor` 额外受「只能管自己文章」「不能直接发布」限制 |

### 8.3 角色矩阵

| 能力 | admin | editor | user |
| --- | --- | --- | --- |
| 阅读公开文章 | ✅ | ✅ | ✅ |
| 评论 / 点赞 / 收藏 | ✅ | ✅ | ✅ |
| 新建/编辑文章 | ✅ | 仅自己的 | ❌ |
| 直接发布 / 定时发布 | ✅ | ❌（提交审核） | ❌ |
| 审核 / 撤回 / 删除他人文章 | ✅ | ❌ | ❌ |
| 用户管理 / 站点设置 / 备份 | ✅ | ❌ | ❌ |
| 审计日志 | ✅ | 只读（按权限） | ❌ |

---

## 9. 文件存储（本地 / S3 兼容）

`src/lib/storage.ts`：

### 9.1 上传安全链路

1. **扩展名与 MIME 双向校验**：`mimeExtensions` 白名单，扩展名必须与声明 MIME 匹配；**禁止 SVG**（防 XSS）。
2. **大小限制**：`MAX_IMAGE_MB=10`、`MAX_AUDIO_MB=50`、`MAX_VIDEO_MB=200`、附件默认 20MB。
3. **魔数校验**：JPEG/PNG/GIF/WebP/AVIF/MP3/OGG/WAV/MP4/WebM/PDF/ZIP 逐字节比对文件头，内容与声明不符直接 415。
4. **路径安全**：`safeKey()` 拒绝绝对路径、`..`、空段、非法字符；本地读取时 `realpath` 二次校验，防目录穿越。
5. **去重**：按内容 SHA-256 校验和识别重复文件。

### 9.2 两种驱动

| 驱动 | 配置 | 说明 |
| --- | --- | --- |
| `local` | `STORAGE_DRIVER=local`、`UPLOAD_DIR` | 文件落盘，通过 `/api/files/[...path]` 读取 |
| `s3` | `STORAGE_DRIVER=s3` + `S3_*` | 任意 S3 兼容对象存储 |

S3 关键点（腾讯云 COS 实测）：

```env
STORAGE_DRIVER=s3
S3_REGION=ap-guangzhou
S3_ENDPOINT=https://cos.ap-guangzhou.myqcloud.com
S3_BUCKET=111-1310044549
S3_PUBLIC_URL=https://111-1310044549.cos.ap-guangzhou.myqcloud.com
S3_FORCE_PATH_STYLE=false        # COS/R2 必须虚拟主机风格
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```

- `S3_FORCE_PATH_STYLE=false` 表示 `https://bucket.cos.region.myqcloud.com/key`；留空时若设置了 `S3_ENDPOINT` 会默认走 path-style，COS 会 403/404。
- 私有桶下载走 120 秒签名 URL；公开桶直接返回 `S3_PUBLIC_URL + key`。
- 桶策略建议「公有读私有写」：验证方法——请求不存在的对象返回 `404` 而不是 `403`。
- 换供应商（COS / OSS / R2 / MinIO / AWS S3）**只改 `S3_*` 环境变量，不改代码**；阿里云 OSS 的 endpoint 与 `S3_PUBLIC_URL` 与 COS 不同，详见 [STORAGE.md 第 6 节](STORAGE.md#6-怎么修改存储配置--切换到其他-s3-兼容存储)。

### 9.3 大文件直传对象存储（绕过运行时请求体上限）

托管平台的函数运行时对**单个请求体**有硬上限（实测约 **10MB**），超限请求会被网关直接掐断连接，而不是返回可解析的错误 JSON——前台因此报「服务器返回了无法识别的响应」。音乐（50MB）和大封面视频（200MB）都会踩到。

解决方案：**大文件的字节不经过应用服务器**，浏览器用服务端签发的预签名 PUT 地址直接上传到 COS。

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant S as 应用服务器
    participant C as 对象存储 COS
    B->>S: POST /api/v1/media/presign（仅元数据）
    S-->>B: 预签名 uploadUrl + key + url
    B->>C: PUT uploadUrl（文件字节直传）
    C-->>B: 200
    B->>S: POST /api/v1/media/complete（key/大小/checksum）
    S->>C: HeadObject 校验存在与大小
    S->>S: 去重 + 服务端重算 URL + 建 Media 记录
    S-->>B: 201
```

分流规则（[admin/api.ts](../src/components/admin/api.ts)）：

| 文件大小 | 路径 | 说明 |
| --- | --- | --- |
| `≤ 9MB` | 原 multipart 经服务器 | 可触发服务端图片处理（压缩/转 WebP/水印/读宽高） |
| `> 9MB` | 浏览器直传 COS | 原样保存，不做图片处理（大文件基本是视频）；阈值留 1MB 余量给 multipart 开销 |

关键约束：

- **直传必须配置桶的 CORS 跨域规则**，否则浏览器预检失败，前端报「直传存储失败：请检查网络，或确认对象存储已配置允许本站的 CORS 跨域规则」。CORS 只能用主账号在控制台配置（子账号只有对象级权限）。
- `complete` 阶段用 `HeadObject` 复核对象大小、服务端重算公网 URL（防客户端伪造）、按 checksum 去重，创建失败时会清理已上传对象。

完整开通流程、CORS 配置步骤与验证脚本见 **[STORAGE.md](STORAGE.md)**。

---

## 10. 内容能力（发布/版本/导入/渲染）

### 10.1 文章状态机

```mermaid
stateDiagram-v2
    state "草稿" as draft
    state "待审核" as pending
    state "已发布" as published
    state "定时待发" as scheduled
    state "已撤回" as withdrawn
    state "回收站" as deleted

    [*] --> draft
    draft --> pending: editor 提交审核
    pending --> draft: 审核退回
    pending --> published: admin 审核通过
    draft --> published: admin 直接发布
    scheduled --> published: 到达发布时间
    published --> withdrawn: 手动撤回或到期下线
    published --> draft: 转回草稿
    withdrawn --> published: 重新发布
    draft --> deleted: 软删除
    published --> deleted: 软删除
    deleted --> draft: 恢复
    deleted --> [*]: 永久删除
```

- 定时任务由页面请求触发（`runDuePostTasks()`），无需外部 crontab；多实例靠 Redis 锁去重。
- `unpublishAt` 到期自动转 `withdrawn` 并给作者发通知。

### 10.2 版本历史

- 每次「保存」（非自动保存）`version + 1` 并写入 `PostVersion`。
- 编辑页可查看历史、与当前内容逐行对比（LCS diff）、一键恢复（恢复也生成新版本）。
- 仅保留最近 100 个版本，超出自动删除（防止表膨胀）。

### 10.3 导入导出

| 功能 | 入口 | 说明 |
| --- | --- | --- |
| Markdown 批量导入 | 后台 → 文章 → 导入 | 支持多文件、front-matter、自动识别标题/日期/标签/分类/摘要；可下载模板 |
| 外部站点导入 | 后台 → 文章 → 外部导入 | 抓取列表页 → 解析正文 → 字段映射（标题/正文/封面/标签）→ 预览 → 入库 |
| 单篇导出 | 编辑页「导出 MD」/ `GET /api/v1/posts/:id/export` | 生成带 front-matter 的 Markdown |

### 10.4 Markdown 渲染管线

```mermaid
flowchart LR
    A["Markdown 文本"] --> B["remark-gfm：表格与任务列表"]
    B --> C["remark-math：数学语法"]
    C --> D["rehype-katex：公式渲染"]
    D --> E["rehype-highlight：代码高亮"]
    E --> F["自定义组件映射"]
    F --> G["标题锚点"]
    F --> H["代码复制按钮"]
    F --> I["图片点击放大"]
    F --> J["gallery 图库块"]
    F --> K["外链新窗口打开"]
```

样式集中在 `globals.css` 的 `.prose-anime`：标题用 `--font-display`（宋体系）左侧紫色竖线、引用块淡紫底、代码块深色圆角、表格横向滚动。

---

## 11. 前端与视觉实现

### 11.1 主题系统

- 主题值存 `localStorage["ori-theme"]`：`dark | light | system`。
- **默认暗色**：`<head>` 内联脚本在水合前设置 `data-theme` 与 `.dark`，避免白屏闪烁；无偏好时强制 `dark`。
- 设计令牌：`:root` 定义 `--paper / --ink / --primary / --secondary`，`[data-theme="light"]` 覆盖为粉色纸感。
- 亮色可读性策略：组件里写死的 `text-white*` / `text-cyan-*` 由 `[data-theme="light"] main ...` 选择器统一改写为墨色/玫红，保证对比度 ≥ 4.5:1。

### 11.2 背景视频

| 场景 | 行为 |
| --- | --- |
| 桌面 | `object-cover` 全屏铺满 |
| 移动端（≤768px） | `object-contain` 完整显示 + 同图 `blur-2xl` 铺满底层，避免竖屏被裁成巨大特写 |
| 移动端默认 | 只显示海报，不加载视频（省流） |
| 减少动效 / 省电 / 弱网 | 只显示海报 |
| 标签页隐藏 | 暂停播放，回到前台恢复 |
| 用户手动关闭 | 写 `localStorage["ori-bg-video"]="off"`，控制条图标切换「关闭/开启背景动画」 |

性能关键：**不在视频上叠加 `backdrop-filter`**（每帧重栅格化会导致滚动卡顿）。视频播放时给 `<html>` 打 `data-bg-video="playing"`，CSS 关闭叠加层的模糊。

### 11.3 音乐播放器

`src/components/music-provider.tsx`：

- **模块级单例** `sharedPlayer` 复用同一个 `HTMLAudioElement`，客户端路由切换不会重建播放器，因此不会「停顿 + 重新缓冲」。
- 卸载时只记录 `playing` 与 `currentTime`，不销毁元素；重新挂载后从记录位置继续。
- 访问自动播放：先尝试带声播放；被浏览器拦截则静音播放，并在首次 `pointerdown/keydown/touchstart` 时恢复声音。
- 用户手动暂停会写 `localStorage["ori-player-paused"]="1"`，下次访问不再自动播放；再次点击播放则清除。
- 音源与封面走 `asset()`，切换曲目只在 `src` 真变化时重载。

### 11.4 静态资源的版本化

媒体文件（`images/ videos/ music/ icons/`）通过平台挂载在 `/_assets/<version>/` 下：

- 构建时 `NEXT_PUBLIC_ASSET_BASE=/_assets/<ASSET_VERSION>/`。
- 组件里统一用 `asset(path)` 拼前缀。
- Middleware 对 `/images/*`、`/videos/*`、`/music/*`、`/icons/*` 做 307 重定向到版本化地址（兼容旧链接/硬编码路径）。
- **不要设置 `next.config.ts` 的 `assetPrefix`**：那会把 `_next/static` 也改写到 `/_assets/<v>/_next/...`，导致 CSS/JS 全 404、页面裸奔。

---

## 12. 安全与合规

### 12.1 响应头（`next.config.ts` 全局注入）

| 头 | 值 |
| --- | --- |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'`（开发额外 `'unsafe-eval'`）；`img-src/media-src` 允许 https；`frame-ancestors 'self'` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `X-Frame-Options` | `SAMEORIGIN` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | 关闭摄像头/麦克风/定位 |

### 12.2 应用层防护

- **同源校验**：所有写接口 `assertSameOrigin()` 校验 `Origin` 与 `Host`/`ALLOWED_ORIGINS`，并拒绝 `sec-fetch-site: cross-site`。
- **限流**：登录按 IP（10 次/15 分钟）+ 账号（5 次/15 分钟）；上传、评论、搜索、访问统计等均有独立桶。
- **审计**：登录成功/失败、文章增删改、恢复、设置变更、用户变更、备份操作写 `AuditLog`，敏感字段脱敏。
- **上传安全**：白名单 + 魔数 + 禁止 SVG + 路径穿越防护（见第 9 节）。
- **密码**：bcrypt 12 轮；密码文章独立 `PostAccess` 表。
- **软删除**：内容删除先入回收站，永久删除需二次确认并记录审计。

### 12.3 密钥管理

| 密钥 | 存放位置 |
| --- | --- |
| 本地开发 | `.env`（已在 `.gitignore`） |
| 平台部署 | 部署源 `build.sh` / `run.sh` 内联 `export`（**不能**放进制品文件，否则构建 Job 失败） |
| 服务器备份 | `/home/admin/.ori-backup.env`（600） |
| 运行时平台配置 | `execution_config.json` 只放非敏感 7 个键 |

---

## 13. 构建与运行机制

### 13.1 构建流程

```mermaid
flowchart TD
    A["读取 assets-version.json 得到版本号"] --> B["导出 NEXT_PUBLIC_ASSET_BASE 为版本目录"]
    B --> C["注入运行期密钥：数据库、Redis、对象存储"]
    C --> D["select-schema 选择 provider 与 schema"]
    D --> E["npm ci 安装依赖"]
    E --> F["generate-client 生成 Prisma Client"]
    F --> G["migrate diff 生成 runtime-schema.sql 与 provider 标记"]
    G --> H["next build，输出 standalone"]
    H --> I["组装 dist：standalone、static、public、prisma、scripts、run.sh"]
    I --> J["平台构建镜像并发布"]
```

`build.sh` 关键行：

```sh
export ASSET_VERSION=$(node -e "JSON.parse(require('fs').readFileSync('assets-version.json','utf8')).version_id")
export NEXT_PUBLIC_ASSET_BASE="/_assets/${ASSET_VERSION}"
npx prisma migrate diff --from-empty --to-schema-datamodel "$SCHEMA" --script --output prisma/runtime-schema.sql
npx next build
```

### 13.2 启动流程

`run.sh`：

1. 载入密钥（本地 `deploy.secrets.sh`，线上为内联 export）。
2. `AUTH_SECRET` 缺失则在 `/tmp/ori-starlight/.auth-secret` 生成并持久化（仅 sqlite/临时环境）。
3. 判断 provider：
   - `sqlite`：把 `blog.db` 复制到 `/tmp/ori-starlight`（容器只读层不可写），`UPLOAD_DIR`、`BACKUP_DIR` 一并指向可写目录。
   - 外部库：直接用环境变量里的连接串。
4. `node scripts/ensure-db.mjs` 同步表结构。
5. `exec node server.js`（standalone 服务器，监听 8000）。

### 13.3 ensure-db 的三条路径

| provider | 策略 |
| --- | --- |
| sqlite | 执行 `runtime-migrate.cjs`（幂等 ALTER TABLE 增量） |
| pg / mysql，且镜像里有 Prisma CLI | `prisma db push --skip-generate` |
| pg / mysql，standalone（无 CLI） | 校验 `runtime-schema.sql` 的 provider 标记 → 先探测 `Setting` 表是否存在 → 存在则跳过；否则执行 DDL（`CREATE TABLE` 自动改 `IF NOT EXISTS`，重复对象错误视为成功） |

这样既能首次自动建表，也保证每次冷启动不重复执行 DDL、不拖慢启动。

### 13.4 standalone 产物

```
dist/
├── server.js               # Next standalone 服务
├── .next/static/           # 前端静态资源（CSS/JS）
├── public/                 # 公共文件（不含超 10MB 的大媒体）
├── prisma/                 # schema、runtime-schema.sql、provider 标记
├── scripts/                # select-schema / ensure-db（运行期需要）
└── run.sh
```

---

## 14. 从零搭建完整教程

> 先选路线，不用全看：
>
> - **只在 Windows 上本地看看** → 看 14.2
> - **要把站放到 Linux 服务器上给别人访问** → 看 14.3
> - **两个都要**（最常见）→ 先 14.2，再 14.3，最后看 14.4
>
> 每一步都写了「敲什么命令」和「你应该看到什么」，看不到就当出错，直接看该小节末尾的常见问题。

### 14.1 先搞清 3 个东西

| 东西 | 是什么 | 必须吗 | 不装会怎样 |
| --- | --- | --- | --- |
| Node.js | 运行这个网站的引擎 | ✅ 必须 | 什么都跑不起来 |
| 数据库 | 存文章、用户、设置的地方 | ✅ 必须 | 没有内容可显示 |
| Redis | 加速用的缓存 | ❌ 可选 | 网站照常跑，只是慢一点、只能单实例 |

数据库有三种选择，**代码完全不用改**，只换一个连接地址：

| 选择 | 适合谁 | 难易 |
| --- | --- | --- |
| SQLite | 本地自己看、只想快速体验 | 最简单，文件即数据库，零安装 |
| MySQL | 放服务器长期用（本站在用） | 中等，要装服务、建库 |
| PostgreSQL | 同样适合线上，功能更强 | 中等 |

---

### 14.2 Windows 本地搭建（10 分钟，全程照抄）

#### 第 1 步：装 Node.js

1. 打开 <https://nodejs.org/zh-cn>，下载 **20 LTS** 的 Windows 安装包（`.msi`）。
2. 双击安装，一路「下一步」，保持默认选项。
3. 装完**关掉所有命令行窗口**，重新打开 PowerShell（`Win + X` → 终端 / Windows PowerShell）。

验证：

```powershell
node -v
npm -v
```

应该看到类似：

```
v20.19.1
10.8.2
```

> 如果提示「不是内部或外部命令」，说明没装成功或终端没重开。重开终端仍不行就重装 Node。

#### 第 2 步：把项目放到一个简单路径

把整个项目文件夹放到类似 `D:\ori-blog` 的位置。

- 路径里**尽量全英文、无空格**（`D:\ori-blog` 可以，`D:\我的 项目\博客` 容易出怪问题）
- 不要放在 `C:\Program Files` 下（需要管理员权限）

然后：

```powershell
cd D:\ori-blog
dir
```

应该能看到 `package.json`、`prisma`、`src` 等。

#### 第 3 步：安装依赖

```powershell
npm ci
```

成功会看到 `added 600+ packages` 之类的输出。

> 如果卡住或报网络错误，先换国内镜像：`npm config set registry https://registry.npmmirror.com`，然后重新执行 `npm ci`。

#### 第 4 步：生成配置文件 `.env`

```powershell
Copy-Item .env.example .env
notepad .env
```

记事本打开后，**只改这 3 行**（其它保持默认）：

```env
DATABASE_URL=file:./blog.db
AUTH_SECRET=这里粘贴下面命令生成的值
ADMIN_PASSWORD=你的后台密码（至少 12 位）
```

生成 `AUTH_SECRET`（复制输出的那一串 64 位字符串）：

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

改完保存关闭。

#### 第 5 步：建表 + 初始化数据

三条命令依次执行：

```powershell
npm run db:generate
npm run db:ensure
npm run db:seed
```

应该看到：

```
[generate-client] provider=sqlite schema=prisma/schema.prisma
✔ Generated Prisma Client
[ensure-db] provider=sqlite, running runtime migration
...seed 完成...
```

#### 第 6 步：启动网站

```powershell
npm run dev
```

应该看到：

```
▲ Next.js 15.5.29
- Local:  http://localhost:3000
✓ Ready in 3.5s
```

**这个窗口不要关**，关了网站就停了。

#### 第 7 步：打开看看

| 地址 | 是什么 |
| --- | --- |
| <http://localhost:3000> | 博客前台 |
| <http://localhost:3000/admin> | 后台管理 |
| <http://localhost:3000/api/v1/health> | 健康检查（能打开就说明服务和数据库都通） |

后台账号：`admin`，密码是第 4 步你写进 `.env` 的 `ADMIN_PASSWORD`。

能看到首页、能进后台、能打开「站点设置」= 本地搭建成功。

#### 第 8 步：以后怎么启动 / 停止

| 想做什么 | 怎么做 |
| --- | --- |
| 开发时启动 | `npm run dev` |
| 停止 | 在运行窗口按 `Ctrl + C` |
| 用生产模式本地跑一遍 | `npm run build` 然后 `npm run start` |

#### Windows 常见问题

| 看到的错误 | 原因 | 解决 |
| --- | --- | --- |
| `'npm' 不是内部或外部命令` | Node 没装好 / 终端没重开 | 重装 Node，然后重开 PowerShell |
| `EADDRINUSE :3000` | 3000 端口被占用 | `netstat -ano \| findstr :3000` 查 PID，再 `taskkill /PID 数字 /F` |
| `EPERM ... query_engine-windows.dll.node` | 有 `npm run dev` 正在运行，或有杀毒软件占用 | 先 `Ctrl + C` 停掉 dev，再执行 `npm run db:generate` |
| 页面没样式 / 白屏 | 上次构建残留 | 删掉 `.next` 文件夹，重新 `npm run dev` |
| 一直跳回登录页 | 改过 `AUTH_SECRET`，旧登录状态失效 | 清掉该站点的 Cookie，重新登录 |
| 后台登录提示密码错 | `.env` 里改的密码没有重新 seed | 改完 `.env` 后重新执行 `npm run db:seed` |

---

### 14.3 Linux 服务器搭建（以 Ubuntu 22.04 为例，20 分钟）

> 下面的命令都以有 `sudo` 权限的用户执行。整段复制粘贴即可。
> 用的是 **MySQL + 本机 Redis + 本地磁盘存文件**，这是最省钱的组合。

#### 第 1 步：更新系统

```bash
sudo apt update && sudo apt upgrade -y
```

#### 第 2 步：安装 Node.js 20

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v
```

应该看到 `v20.x` 和 `10.x`。

> 国内服务器下载慢，可以装完先换镜像：`npm config set registry https://registry.npmmirror.com`

#### 第 3 步：安装 MySQL 并建库

```bash
sudo apt install -y mysql-server
sudo systemctl enable --now mysql
sudo mysql
```

进入 `mysql>` 提示符后，**整段粘贴**（把 `你的数据库密码` 换成自己的强密码）：

```sql
CREATE DATABASE ori_blog CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'ori'@'localhost' IDENTIFIED BY '你的数据库密码';
GRANT ALL PRIVILEGES ON ori_blog.* TO 'ori'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

验证能连上：

```bash
mysql -u ori -p -e "SHOW DATABASES;"   # 输入密码后应看到 ori_blog
```

#### 第 4 步：安装 Redis 并设密码

```bash
sudo apt install -y redis-server
sudo sed -i 's/^# requirepass .*/requirepass 你的Redis密码/' /etc/redis/redis.conf
sudo systemctl restart redis-server
redis-cli -a '你的Redis密码' ping
```

应该返回：

```
PONG
```

> 安全提醒：确认 `/etc/redis/redis.conf` 里是 `bind 127.0.0.1 ::1`，**不要让 6379 暴露到公网**；MySQL 的 3306 同理。

#### 第 5 步：把代码传到服务器

**方式一：从 Git 仓库拉（推荐）**

```bash
sudo apt install -y git
git clone 你的仓库地址 ~/ori-blog
```

**方式二：从 Windows 上传**（在 Windows PowerShell 里执行，不是服务器里）

```powershell
scp -r "D:\ori-blog" admin@服务器IP:/home/admin/
```

> 上传前把 `node_modules`、`.next` 删掉，能省几百 MB 和十几分钟。

#### 第 6 步：写 `.env`

```bash
cd ~/ori-blog
cp .env.example .env
nano .env      # 或 vim .env
```

粘贴下面这份，按注释改掉密码和域名：

```env
NODE_ENV=production
NEXT_PUBLIC_SITE_URL=http://服务器IP:3000
PORT=3000

# 用命令生成：node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
AUTH_SECRET=至少32位的随机字符串
ADMIN_USERNAME=admin
ADMIN_EMAIL=你的邮箱
ADMIN_PASSWORD=至少12位的后台密码

DATABASE_URL=mysql://ori:你的数据库密码@127.0.0.1:3306/ori_blog
REDIS_URL=redis://:你的Redis密码@127.0.0.1:6379/3

STORAGE_DRIVER=local
UPLOAD_DIR=./public/uploads
ALLOWED_ORIGINS=http://服务器IP:3000
```

保存退出（nano：`Ctrl + O` 回车，`Ctrl + X`）。

#### 第 7 步：装依赖 + 建表 + 初始化

```bash
npm ci
npx prisma db push --schema prisma/schema.mysql.prisma --skip-generate
npm run db:seed
```

应该看到 `Your database is now in sync with your Prisma schema`，以及 seed 完成提示。

验证表已经建好（应有 38 张）：

```bash
mysql -u ori -p -e "USE ori_blog; SHOW TABLES;" | wc -l
```

#### 第 8 步：构建并试跑

```bash
npm run build
npm run start
```

看到 `Ready` 后，**先在服务器上自测**：

```bash
curl -I http://127.0.0.1:3000
```

返回 `HTTP/1.1 200` 就说明应用没问题。然后浏览器打开 `http://服务器IP:3000`。

> 浏览器打不开但服务器上 curl 能通 → 是防火墙或云厂商安全组没放行 3000 端口。

#### 第 9 步：让它常驻（关掉 SSH 也不停）

`npm run start` 是前台进程，断开 SSH 就没了。用 systemd 托管：

```bash
sudo nano /etc/systemd/system/ori-blog.service
```

写入（注意 `User` 和 `WorkingDirectory` 换成你自己的）：

```ini
[Unit]
Description=Ori Starlight Blog
After=network.target mysql.service redis-server.service

[Service]
Type=simple
User=admin
WorkingDirectory=/home/admin/ori-blog
EnvironmentFile=/home/admin/ori-blog/.env
ExecStart=/usr/bin/npm run start
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

启用：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now ori-blog
sudo systemctl status ori-blog
sudo journalctl -u ori-blog -f      # 实时看日志，Ctrl+C 退出
```

以后常用命令：

```bash
sudo systemctl restart ori-blog   # 改完代码重启
sudo systemctl stop ori-blog      # 停止
sudo systemctl status ori-blog    # 看状态
```

#### 第 10 步：放行端口

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80,443/tcp
sudo ufw allow 3000/tcp    # 后面用 Nginx 反代了可以删掉这条
sudo ufw enable
```

同时去云厂商控制台的**安全组**放行同样的端口。

> 绝对不要把 3306（MySQL）、6379（Redis）放行到公网。

#### 第 11 步（推荐）：Nginx + 域名 + HTTPS

用 80/443 访问、并且以后能上证书：

```bash
sudo apt install -y nginx
sudo nano /etc/nginx/sites-available/ori-blog
```

```nginx
server {
    listen 80;
    server_name blog.example.com;        # 换成你的域名

    client_max_body_size 200m;           # 允许上传大视频

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/ori-blog /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 免费 HTTPS 证书
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d blog.example.com
```

上了 Nginx 之后，把 `.env` 里的 `NEXT_PUBLIC_SITE_URL` 改成 `https://blog.example.com`，并同步改 `ALLOWED_ORIGINS`，然后 `sudo systemctl restart ori-blog`。

#### 如果服务器是 CentOS / 阿里云 Linux

把 `apt` 换成 `dnf` 即可，主要差异：

```bash
sudo dnf install -y nodejs npm
sudo dnf install -y mysql-server redis
sudo systemctl enable --now mysqld redis
sudo firewall-cmd --permanent --add-service=http --add-service=https
sudo firewall-cmd --reload
```

注意：CentOS 上 MySQL 服务名是 `mysqld`、Redis 服务名是 `redis`，Redis 配置同样在 `/etc/redis/redis.conf`。

#### Linux 常见问题

| 看到的错误 | 原因 | 解决 |
| --- | --- | --- |
| `npm ci` 很久不动 | 走国外源慢 | `npm config set registry https://registry.npmmirror.com` |
| `Access denied for user 'ori'` | 密码错 / 用户没建在 `localhost` | 重新执行第 3 步，确认 `'ori'@'localhost'` |
| 构建时报连不上数据库 | 通常是改回了静态预渲染 | 本项目根布局有 `dynamic = "force-dynamic"`，不要删 |
| 浏览器 502 / 无法访问 | 服务没起来或端口没放行 | `systemctl status ori-blog`、`curl -I 127.0.0.1:3000`、查安全组 |
| 上传图片报 413 | Nginx 体积限制 | 加 `client_max_body_size 200m;` 后 reload |
| 页面时间差 8 小时 | 服务器时区不是中国 | `sudo timedatectl set-timezone Asia/Shanghai` |
| 重启后网站打不开 | 服务没设开机自启 | `sudo systemctl enable ori-blog` |

---

### 14.4 两个都要：推荐的日常流程

```mermaid
flowchart LR
    A["Windows 本地改代码"] --> B["npm run dev 本地看效果"]
    B --> C["git push 或 scp 上传"]
    C --> D["服务器 git pull"]
    D --> E["npm ci 与 npm run build"]
    E --> F["systemctl restart ori-blog"]
    F --> G["浏览器验证"]
```

要点：**线上数据在 MySQL，本地默认 SQLite，两边数据互不影响**。想本地也连线上库调试，把 `.env` 的 `DATABASE_URL` 改成同一个 MySQL 地址即可（改完要重新 `npm run db:generate`）。

---

### 14.5 可选：接对象存储（腾讯云 COS）

本地磁盘够用就可以跳过。要换成对象存储时：

> 完整开通流程（含**最小权限子账号策略**）与**大文件直传所需的 CORS 配置**，见 **[STORAGE.md](STORAGE.md)**。以下是快速版。

1. COS 控制台建桶，地域 `ap-guangzhou`，权限选**公有读私有写**。
2. 访问管理 CAM 建**只读单桶**的子账号，拿 SecretId / SecretKey（不要用主账号密钥）。
3. `.env` 追加：

```env
STORAGE_DRIVER=s3
S3_REGION=ap-guangzhou
S3_ENDPOINT=https://cos.ap-guangzhou.myqcloud.com
S3_BUCKET=你的桶名
S3_PUBLIC_URL=https://你的桶名.cos.ap-guangzhou.myqcloud.com
S3_FORCE_PATH_STYLE=false
S3_ACCESS_KEY_ID=你的SecretId
S3_SECRET_ACCESS_KEY=你的SecretKey
```

4. 重启服务，后台传一张图测试：桶里能看到文件、返回的 URL 能直接打开 200。
5. 若需上传 >10MB 的大文件（视频/音乐），到桶的**安全管理 → 跨域访问 CORS** 添加允许站点域名 `PUT/GET/HEAD/POST` 的规则，详见 [STORAGE.md](STORAGE.md#4-跨域访问cors配置)。

> 关键坑：`S3_FORCE_PATH_STYLE` 必须是 `false`，COS 不支持路径风格地址。

---

### 14.6 搭完自检清单

- [ ] `node -v` 是 20 或更高
- [ ] `.env` 里 `AUTH_SECRET` ≥ 32 位，`ADMIN_PASSWORD` ≥ 12 位
- [ ] 数据库能连，`ori_blog` 里有 38 张表
- [ ] `redis-cli -a 密码 ping` 返回 `PONG`（如果装了 Redis）
- [ ] 首页 200、`/api/v1/health` 显示 `database: up`
- [ ] 后台能登录、能保存文章、能上传图片
- [ ] 服务器上 `systemctl enable ori-blog` 已设置开机自启


## 15. 部署到线上

### 15.1 部署前检查清单

- [ ] `npx tsc --noEmit` 通过、`next lint` 无告警
- [ ] `npm test` 全绿
- [ ] `.env` / `.env.example` **不能**出现在部署源（平台判定 HIGH_RISK_FILE 直接拒绝）
- [ ] 单文件 ≤ 10MB（`public/videos/bg.mp4` 这类大文件只放平台的版本化资产目录）
- [ ] `build.sh` / `run.sh` 必须是 **LF** 换行
- [ ] 生成了**全新的** `assets-version.json`（复用旧版本会 SERVICE_993511）
- [ ] `execution_config.json` 只含允许的运行时键

### 15.2 execution_config 允许的键

```json
{
  "HOSTNAME": "0.0.0.0",
  "PORT": "8000",
  "NEXT_PUBLIC_SITE_URL": "https://你的域名",
  "NEXT_PUBLIC_ASSET_BASE": "/_assets/新版本号/",
  "ALLOWED_ORIGINS": "https://你的域名",
  "STORAGE_DRIVER": "s3"
}
```

**禁止**把 `DATABASE_URL`、`AUTH_SECRET`、`S3_SECRET_ACCESS_KEY` 放进来——平台会返回 `SERVICE_993511 invalid deploy site configuration`。密钥要内联在部署源的 `build.sh` / `run.sh` 里。

### 15.3 部署命令

```powershell
$exe = '<部署命令行工具路径>'   # 平台提供的部署 CLI

# 1) 生成新资产版本并改写 execution_config（每次部署都必须换）
$v = [guid]::NewGuid().ToString('N')

# 2) 创建部署
& $exe deployments create `
  --site-id 37mkhyttc0sxa1bnxr8 `
  --type function-web `
  --source-dir 'C:\path\to\deploy-source' `
  --execution-config 'C:\path\to\deploy-source\execution_config.json' `
  --app-tags '167,267,289' `
  --title '描述这次改了什么'

# 3) 等待（单次 wait 约 60s 返回，未完成就再等一次）
& $exe deployments wait --deployment-id dep_xxx
```

成功后 `status=9`、`progress_percent=100`。

### 15.4 部署后验证清单

```powershell
# 1) 首页可访问且资产版本已切换
(Invoke-WebRequest 'https://你的域名/' -UseBasicParsing).Content.Contains('/_assets/新版本/')

# 2) CSS/JS 不 404（页面不是裸的）
# 3) 健康检查
Invoke-WebRequest 'https://你的域名/api/v1/health' -UseBasicParsing

# 4) 关键文案/功能点
# 5) 后台登录 → 保存一篇文章（验证写库）
```

---

## 16. 备份与恢复体系

### 16.1 双层备份链路

```mermaid
flowchart LR
    A[("MySQL ori_blog")] -->|"每天 03:30 mysqldump"| B["服务器 /home/admin/backups"]
    B -->|"保留 14 天自动清理"| B
    B -->|"每天 09:00 增量拉取"| C["G 盘：情侣/数据备份"]
    C -->|"人工可选"| D["网盘或离线备份"]
```

### 16.2 服务器端（Linux cron）

脚本：`/home/admin/backup-mysql.sh`，配置：`/home/admin/.ori-backup.env`（600）。

```cron
30 3 * * * set -a; . /home/admin/.ori-backup.env; set +a; /bin/sh /home/admin/backup-mysql.sh >> /home/admin/backup.log 2>&1
```

特性：`--single-transaction`（InnoDB 一致性快照，不锁表）、`--quick`、`--no-tablespaces`、gzip -9、失败自动删除半成品、gzip 完整性校验、按 `KEEP_DAYS` 清理旧文件。

手动执行：

```powershell
ssh admin@49.233.130.136 "set -a; . /home/admin/.ori-backup.env; set +a; /bin/sh /home/admin/backup-mysql.sh"
```

### 16.3 Windows 端（每日拉取）

- 脚本：`C:\Users\Jiao\Documents\ori-backup\sync-server-backup.ps1`
- 计划任务：`Ori-Backup-Sync`，每天 09:00，错过计划后自动补跑
- 目标目录：`G:\情侣\数据备份`
- 逻辑：`ssh find` 列出远端 `*.sql.gz` → 与本地比大小 → 只下载新增/变化的文件 → 记录 `sync.log`
- 手动执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\Jiao\Documents\ori-backup\sync-server-backup.ps1"
```

### 16.4 恢复演练

```bash
# 服务器上恢复（先停应用，或恢复到临时库验证）
gunzip -c /home/admin/backups/ori_blog-20261130-033000.sql.gz | mysql -h 127.0.0.1 -u ori -p ori_blog
```

```powershell
# 逻辑快照恢复（跨 provider 迁移时用）
node scripts/backup.mjs .\snapshot.json      # 导出
node scripts/restore.mjs .\snapshot.json     # 导入
```

建议每季度做一次「恢复到一个临时库并抽查行数」的演练，确认备份真的可用。

### 16.5 升级/重部署前的备份

**任何结构变更前**至少执行一次：

```powershell
ssh admin@49.233.130.136 "set -a; . /home/admin/.ori-backup.env; set +a; /bin/sh /home/admin/backup-mysql.sh"
```

---

## 17. 运维手册与故障排查

### 17.1 日常检查

| 检查项 | 命令/位置 |
| --- | --- |
| 服务健康 | `GET /api/v1/health` → `database: up` |
| 缓存是否生效 | `redis-cli -n 3 keys '*'`，访问首页后应出现 `settings:public` |
| 备份是否生成 | `ls -lh /home/admin/backups` |
| 备份日志 | `tail -20 /home/admin/backup.log`、`G:\情侣\数据备份\sync.log` |
| 定时任务 | `crontab -l`、`Get-ScheduledTask -TaskName Ori-Backup-Sync` |
| 审计日志 | 后台 → 审计日志，或 `GET /api/v1/logs` |
| 任务执行记录 | `TaskRun` 表 / 后台任务面板 |

### 17.2 本项目真实踩过的坑

| 现象 | 根因 | 解决 |
| --- | --- | --- |
| 部署报 `SERVICE_993511` | `execution_config` 里塞了 `DATABASE_URL`/`AUTH_SECRET`；或复用了旧 assets 版本 | 只保留允许的 7 个键；每次部署生成新版本号 |
| 部署报 `HIGH_RISK_FILE` | 部署源包含 `.env` / `.env.example` | 从部署源删除 |
| 构建 `BackoffLimitExceeded` | 把 `deploy.secrets.sh` 拷进了制品目录 | 密钥内联到 `build.sh` / `run.sh`，不入制品 |
| 构建 `Can't reach database server` | 构建沙箱访问不到外置 DB，页面被预渲染 | 根布局加 `export const dynamic = "force-dynamic"` |
| 页面全是裸 HTML，CSS/JS 404 | `next.config.ts` 设置了 `assetPrefix`，把 `_next/static` 也改写了 | 删除 `assetPrefix`，媒体改用 `asset()` + `/_assets/<v>/` |
| MySQL `ER_DATA_TOO_LONG` | `String` 在 MySQL 默认 `VARCHAR(191)` | 长文本加 `@db.LongText` |
| MySQL `BLOB/TEXT column used in key specification` | 给外键/索引字段加了 TEXT | 外键与 `@@id` 字段保持默认 VARCHAR |
| MySQL `TEXT can't have a default value` | 带默认值的字段用了 TEXT | 改为 `@db.VarChar(768)` |
| 保存文章提示「请求的记录不存在」 | 无密码访问记录时仍下发 `access: { delete: true }` → Prisma `P2025` | 先查存在性再删除（`existingAccess`） |
| Redis 报 `already connecting/connected` | 连接中重复调用 `connect()` | `redisReady()` 按 `client.status` 分派 |
| 每个请求多 300ms | 冷却判断顺序错误，先用了失效客户端 | 冷却判断放在 `state.client` 之前 |
| Redis 里看不到缓存 | 看的是 db0，应用用的是 db3；且 TTL 很短 | `redis-cli -n 3`；理解 TTL 30s–5min |
| 后台帮助中心文字看不见 | 管理端白底 + `--ink` 仍为暗色主题的浅色值 | 增加 `.prose-anime-light` 固定深色墨值 |
| 亮色主题白字看不见 | 组件写死 `text-white` + 主题只切两个变量 | 亮色主题整块覆盖 `main [class*="text-white"]` 等 |
| 切页面音乐停顿缓冲 | 播放器随路由重挂载，音频重新加载 | 模块级单例复用同一个 `Audio` |
| 播放音乐后喇叭显示叉号 | 图标语义用错（`VolumeX` 表示静音） | 改为 `Video/VideoOff` 表示背景动画开关 |
| 手机背景图被裁得巨大 | 竖屏 `object-cover` 放大裁切 | 移动端 `object-contain` + 模糊底图填充 |

### 17.3 常用排查命令

```powershell
# 部署构建日志
& $exe logs build --deployment-id dep_xxx

# 运行时日志
& $exe logs runtime --site-id 37mkhyttc0sxa1bnxr8

# 查看站点配额
& $exe sites quota

# 查文章接口
Invoke-RestMethod 'https://你的域名/api/v1/posts?pageSize=5'

# 直查数据库（本机临时切到 mysql 客户端后）
npx prisma db execute --url "mysql://..." --stdin   # 只执行 SQL，不返回结果集
```

---

## 18. 已知限制与优化建议

| 限制 | 影响 | 建议 |
| --- | --- | --- |
| 全站 `force-dynamic` | 无静态化，首屏 TTFB 依赖数据库 | 若部署环境能访问 DB，可对公开页面恢复 ISR + `revalidate` |
| 调度器依赖请求触发 | 长时间无人访问时，定时文章会延后发布 | 增加外部 cron 调 `/api/v1/health` 或单独触发接口 |
| 备份与数据库同机 | 磁盘故障会同时丢库和备份 | 已增加 Windows 拉取；建议再加 COS 异地备份 |
| 单实例内存降级 | 无 Redis 时多实例限流/锁不共享 | 生产务必配置 Redis |
| 全文搜索为数据库 LIKE | 大文本下搜索慢 | 引入 PostgreSQL `tsvector` 或 Meilisearch |
| 版本历史最多 100 条 | 早期版本被清理 | 如需长期归档，定期导出 `PostVersion` |
| MySQL 字符串长度 | 默认 `VARCHAR(191)`，需要按字段显式声明 | 新增长文本字段务必同步改 `schema.mysql.prisma` |

### 18.1 扩展新数据库（示例：SQLite → 新 provider）

1. 复制 `schema.postgresql.prisma` 为 `schema.xxx.prisma`，改 `provider` 与特殊列类型。
2. 在 `select-schema.mjs` 的 `SCHEMA_BY_PROVIDER` 加映射，并补前缀识别。
3. `package.json` 的 `prisma` 段与构建脚本无需改动，`generate-client` 会自动生效。
4. 用 `prisma validate` 与 `db push` 在测试库验证。

---

## 19. 附录

### 19.1 环境变量全量清单

> 逐行含义、改哪个文件、本地与线上的区别，见 **[CONFIG.md](CONFIG.md)**。下表为速查。

| 变量 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- |
| `DATABASE_URL` | ✅ | `file:./blog.db` | 前缀决定 provider：`file:` / `postgresql://` / `mysql://` |
| `DB_PROVIDER` | ❌ | 自动识别 | `sqlite` / `postgresql` / `mysql`，用于强制指定 |
| `AUTH_SECRET` | 生产必填 | 开发内置 | JWT 签名密钥，生产要求 ≥ 32 字符 |
| `NEXT_PUBLIC_SITE_URL` | ✅ | `http://localhost:3000` | 站点绝对地址，用于 SEO/OG/RSS |
| `NEXT_PUBLIC_ASSET_BASE` | 生产 | 空 | 媒体版本化前缀 `/_assets/<version>/` |
| `ALLOWED_ORIGINS` | 生产 | 空 | 同源校验白名单，逗号分隔 |
| `REDIS_URL` | ❌ | 空 | 例：`redis://:密码@host:6379/3` |
| `STORAGE_DRIVER` | ❌ | `local` | `local` / `s3` |
| `UPLOAD_DIR` | ❌ | `./public/uploads` | 本地存储目录 |
| `MAX_IMAGE_MB` / `MAX_AUDIO_MB` / `MAX_VIDEO_MB` | ❌ | 10 / 50 / 200 | 上传体积上限 |
| `S3_REGION` / `S3_BUCKET` | s3 必填 | — | 区域与桶名 |
| `S3_ENDPOINT` | s3 可选 | — | 自定义端点（COS/R2/MinIO） |
| `S3_PUBLIC_URL` | s3 推荐 | — | 公网访问前缀 |
| `S3_FORCE_PATH_STYLE` | s3 关键 | 空 | COS/R2 必须 `false` |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | s3 必填 | — | 访问密钥 |
| `ADMIN_USERNAME` / `ADMIN_EMAIL` / `ADMIN_PASSWORD` | seed 用 | admin / admin@example.com / — | 初始化管理员；生产密码 ≥ 12 位 |
| `EDITOR_USERNAME` / `EDITOR_EMAIL` / `EDITOR_PASSWORD` | ❌ | editor | 可选的编辑账号 |
| `SMTP_*` | ❌ | 空 | 邮件通知（订阅/找回） |
| `GITHUB_CLIENT_ID` / `GOOGLE_CLIENT_ID` 等 | ❌ | 空 | 第三方登录预留 |
| `LOG_LEVEL` | ❌ | `info` | 日志级别 |
| `BACKUP_DIR` | ❌ | `./backups` | 逻辑备份输出目录 |

### 19.2 API 一览（59 个）

**认证**
`POST /api/v1/auth/login`、`POST /api/v1/auth/logout`、`GET /api/v1/auth/me`、`POST /api/v1/auth/password`、`POST /api/v1/auth/register`

**文章**
`GET/POST /api/v1/posts`、`GET/PATCH/DELETE /api/v1/posts/[id]`、`POST /api/v1/posts/bulk`、`POST /api/v1/posts/import`、`GET /api/v1/posts/import/template`、`POST /api/v1/posts/import-external`、`GET /api/v1/posts/[id]/export`、`POST /api/v1/posts/[id]/restore`、`DELETE /api/v1/posts/[id]/permanent`、`GET/POST /api/v1/posts/[id]/versions`、`POST /api/v1/posts/[id]/versions/[versionId]/restore`

**互动**
`GET/POST /api/v1/comments`、`PATCH/DELETE /api/v1/comments/[id]`、`POST /api/v1/comments/bulk`、`POST /api/v1/posts/[id]/like`、`POST /api/v1/posts/[id]/favorite`、`POST /api/v1/posts/[id]/view`、`POST /api/v1/posts/[id]/share`、`GET /api/v1/posts/[id]/qr`、`POST /api/v1/posts/[id]/access`、`GET /api/v1/me/favorites`、`GET /api/v1/me/history`、`GET/POST /api/v1/reports`

**媒体与附件**
`GET/POST /api/v1/media`、`GET/PATCH/DELETE /api/v1/media/[id]`、`GET /api/v1/media/[id]/references`、`POST /api/v1/media/[id]/restore`、`POST /api/v1/posts/[id]/attachments`、`GET /api/v1/attachments/[id]`、`GET /api/v1/attachments/[id]/download`、`GET /api/files/[...path]`

**分类法**
`GET/POST /api/v1/categories`、`GET/PATCH/DELETE /api/v1/categories/[id]`、`GET/POST /api/v1/tags`、`GET/PATCH/DELETE /api/v1/tags/[id]`、`GET /api/v1/post-redirects/[slug]`

**站点**
`GET/PUT /api/v1/settings`、`GET /api/v1/health`、`GET /api/v1/stats`、`GET /api/v1/search`、`GET /api/v1/stats`、`GET /api/v1/music`、`GET/PATCH/DELETE /api/v1/music/[id]`、`POST /api/v1/music/[id]/play`

**后台管理**
`GET/POST/PATCH/DELETE /api/v1/admin/resources/[resource]`、`GET/POST /api/v1/users`、`GET/PATCH/DELETE /api/v1/users/[id]`、`GET /api/v1/logs`、`GET /api/v1/logs/export`、`GET/POST /api/v1/backup`、`GET /api/v1/recycle`、`POST /api/v1/danger`

### 19.3 设置项分组

| 分组 | 代表键 |
| --- | --- |
| `site` / `branding` | `siteName`、`tagline`、`siteDescription`、`siteLogo`、`favicon`、`footerText`、`icp`、社交链接 |
| `content` | 公告、赞赏、关于页、写作指南、帮助中心内容 |
| `appearance` | 背景开关、视频/海报、移动端开关、遮罩透明度、预加载策略、主题色 |
| `performance` | `searchCacheSeconds`、`statsCacheSeconds`、推荐权重 |
| `player` | 播放器开关、默认音量、默认播放模式 |
| `seo` | 站点描述、关键词、OG 图、维护模式 |

> `Setting.isPublic=true` 的键才会进入 `settings:public` 公共缓存；`analyticsCode` 等私有键只走后台读取。

### 19.4 常用命令速查

```powershell
npm run dev            # 开发
npm run build          # 生产构建（自动 generate client）
npm run start          # 启动 standalone/next server
npm run typecheck      # tsc --noEmit
npm run lint           # ESLint
npm test               # vitest 单测
npm run test:smoke     # 冒烟测试
npm run db:generate    # 重新生成 Prisma Client
npm run db:ensure      # 同步表结构
npm run db:push        # prisma db push
npm run db:seed        # 初始化数据
```

### 19.5 本次迭代变更记录

| 变更 | 文件 |
| --- | --- |
| 页脚改为「如有问题，请联系邮箱：2314083421@qq.com」 | `src/components/site-footer.tsx` |
| 修复保存文章 404（无密码记录时不再嵌套 delete） | `src/lib/posts.ts` |
| 管理端 Markdown 预览白字不可见 | `src/app/globals.css`、`src/components/admin/HelpCenter.tsx`、`MarkdownCheatsheet.tsx` |
| 设置公共缓存 30s → 300s | `src/lib/settings.ts` |
| 音乐跨路由不断播 + 自动播放 | `src/components/music-provider.tsx` |
| 背景动画按钮图标语义修正、移动端完整显示 | `src/components/video-background.tsx` |
| MySQL 每日备份脚本 | `scripts/backup-mysql.sh` |
| Windows 每日拉取备份 | `scripts/sync-server-backup.ps1` |

---

**文档结束**  
如需继续扩展方向：异地备份（COS）、全文搜索、ISR 静态化、多语言、第三方登录接入。
