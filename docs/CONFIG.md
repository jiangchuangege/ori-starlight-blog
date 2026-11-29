# 配置指南：数据库与对象存储（COS）

本文档回答三个问题：**改哪个文件**、**每一行是什么意思**、**改完怎么生效和验证**。

> 本文只讲「怎么配置」。对象存储开通、大文件直传原理、CORS 配置见 [STORAGE.md](STORAGE.md)；数据模型见 [DATABASE.md](DATABASE.md)。

---

## 1. 改哪个文件

所有配置都是**环境变量**，没有写死在代码里。按运行环境改不同位置：

| 运行环境 | 改哪个文件 | 改完如何生效 |
| --- | --- | --- |
| 本地开发 | 项目根目录的 **`.env`**（从 `.env.example` 复制一份） | 重启 `npm run dev` |
| 本地模板（参考） | **`.env.example`**（可提交，含逐行注释） | 仅作模板，不参与运行 |
| 线上（托管平台） | 部署源的 **`build.sh` / `run.sh`**（放密钥）；**`execution_config.json`**（放非敏感键） | 重新部署 |

约定：

- `.env` 已被 `.gitignore` 忽略，**禁止提交**，里面是真实密码/密钥。
- `.env.example` 是给人看的模板，值是占位符，可以提交。
- 线上为什么分两处：平台禁止把 `DATABASE_URL`、`AUTH_SECRET`、`S3_SECRET_ACCESS_KEY` 放进 `execution_config.json`（会报 `SERVICE_993511`），所以敏感值必须内联在 `build.sh` / `run.sh`。

复制模板的命令：

```sh
cp .env.example .env          # Linux / macOS
Copy-Item .env.example .env   # Windows PowerShell
```

---

## 2. 数据库配置逐行说明

`.env` 里的数据库相关行：

```env
DATABASE_URL=file:./blog.db
# DATABASE_URL=postgresql://user:pass@host:5432/ori_blog?schema=public
# DATABASE_URL=mysql://user:pass@host:3306/ori_blog
# DB_PROVIDER=
```

| 行 | 含义 | 什么时候改 |
| --- | --- | --- |
| `DATABASE_URL` | **数据库连接串**，必填。**前缀决定用哪种数据库**：`file:` → SQLite；`postgresql://` → PostgreSQL；`mysql://` → MySQL | 换数据库时改这一行 |
| `DB_PROVIDER` | **强制指定** `sqlite` / `postgresql` / `mysql`。一般留空，代码按 `DATABASE_URL` 前缀自动识别 | 只有当连接串前缀不在上面三种、或想强制覆盖时才填 |

`DATABASE_URL` 的结构拆解（以 MySQL 为例）：

```
mysql://用户名:密码@主机:端口/库名
 └┬─┘   └──┬──┘ └┬┘ └─┬─┘ └┬┘ └┬┘
 协议     用户   密码  主机  端口 数据库名
```

三种常见写法：

```env
# 1) 本地开发：SQLite 单文件，零依赖，文件落在 prisma/ 目录
DATABASE_URL=file:./blog.db

# 2) 生产：PostgreSQL
DATABASE_URL=postgresql://user:password@host:5432/ori_blog?schema=public

# 3) 生产：MySQL（本项目线上即用这个）
DATABASE_URL=mysql://user:password@host:3306/ori_blog
```

> 真实密码请只写在 `.env` 或线上密钥里，不要在文档/仓库中出现明文。

### 2.1 切换数据库类型的强制步骤

Prisma 在 **生成客户端时**就把数据库类型编译进引擎了，所以：

1. 改 `DATABASE_URL`；
2. **必须重新生成客户端**：`npm run db:generate`；
3. 重新构建/部署（`npm run build` 会自动选择对应 schema）。

**只改连接串、不重新 generate，会报 `PrismaClientInitializationError` 或直接连错引擎。**

代码按前缀自动选 schema（[select-schema.mjs](../scripts/select-schema.mjs)）：

| `DATABASE_URL` 前缀 | 选用的 schema |
| --- | --- |
| `file:` | `prisma/schema.prisma`（SQLite） |
| `postgresql` | `prisma/schema.postgresql.prisma` |
| `mysql` | `prisma/schema.mysql.prisma` |

### 2.2 各环境典型配置

| 环境 | 用什么 | 初始化命令 |
| --- | --- | --- |
| 本地开发 | SQLite | `npm run db:push && npm run db:seed` |
| 生产 MySQL / PostgreSQL | 外部数据库 | `npm run db:migrate`（**禁止**生产用 `db push`） |

---

## 3. 对象存储（腾讯云 COS）配置逐行说明

`.env` 里的存储相关行：

```env
STORAGE_DRIVER=s3
UPLOAD_DIR=./public/uploads
MAX_IMAGE_MB=10
MAX_AUDIO_MB=50
MAX_VIDEO_MB=200

S3_REGION=ap-guangzhou
S3_ENDPOINT=https://cos.ap-guangzhou.myqcloud.com
S3_BUCKET=你的桶名
S3_PUBLIC_URL=https://你的桶名.cos.ap-guangzhou.myqcloud.com
S3_FORCE_PATH_STYLE=false
S3_ACCESS_KEY_ID=你的SecretId
S3_SECRET_ACCESS_KEY=你的SecretKey
```

| 行 | 含义 | 取值 |
| --- | --- | --- |
| `STORAGE_DRIVER` | 存储驱动：文件放本地磁盘还是对象存储 | `local`（默认）或 `s3`。**用 COS 必须填 `s3`** |
| `UPLOAD_DIR` | 本地上传目录 | **仅 `local` 模式生效**，用 `s3` 时可忽略 |
| `MAX_IMAGE_MB` | 图片上传上限（MB） | 默认 `10` |
| `MAX_AUDIO_MB` | 音频上限（MB） | 默认 `50` |
| `MAX_VIDEO_MB` | 视频上限（MB） | 默认 `200` |
| `S3_REGION` | 桶所在地域 | 如 `ap-guangzhou`（广州） |
| `S3_ENDPOINT` | 对象存储 **API 端点**（服务端读写/签发用） | COS：`https://cos.{地域}.myqcloud.com` |
| `S3_BUCKET` | 桶名 | 如 `111-1310044549` |
| `S3_PUBLIC_URL` | **访客读取文件**的公网前缀（前台 `<img>/<video>` 用） | `https://{桶名}.cos.{地域}.myqcloud.com`，**末尾不带 `/`** |
| `S3_FORCE_PATH_STYLE` | 地址风格 | **COS/R2 必须 `false`**（虚拟主机风格）；MinIO 用 `true` |
| `S3_ACCESS_KEY_ID` | 访问密钥 ID | 子账号 SecretId |
| `S3_SECRET_ACCESS_KEY` | 访问密钥 Secret | 子账号 SecretKey，**只放密钥，不提交** |

要点：

- **`S3_ENDPOINT` 和 `S3_PUBLIC_URL` 是两个不同的域名**：前者是服务端调 API 用的网关，后者是浏览器直接看图的地址，不要混填。
- `S3_FORCE_PATH_STYLE` 留空时会根据是否设置了 `S3_ENDPOINT` 推断成 path-style，导致 COS 403/404，所以**务必显式写 `false`**。
- 换成阿里云 OSS 等其他 S3 兼容存储时，只需改这组 `S3_*` 变量，规则见 [STORAGE.md 第 6 节](STORAGE.md#6-怎么修改存储配置--切换到其他-s3-兼容存储)。

---

## 4. 其他常改动变量（简表）

| 变量 | 含义 | 注意 |
| --- | --- | --- |
| `AUTH_SECRET` | JWT 签名密钥 | 生产必须 ≥ 32 位随机串，**必须改掉默认值** |
| `NEXT_PUBLIC_SITE_URL` | 站点绝对地址 | 影响 SEO/OG/RSS/分享二维码，生产用真实 HTTPS 域名 |
| `ALLOWED_ORIGINS` | 允许的跨域来源（逗号分隔） | 默认同源；自定义前端域名时补充 |
| `REDIS_URL` | Redis 连接串 | 可选；不配置则降级为单进程内存缓存/限流 |
| `PORT` | 监听端口 | 本地默认 `3000` |
| `ADMIN_USERNAME/EMAIL/PASSWORD` | 初始化管理员 | 生产密码 ≥ 12 位，首次部署后立即修改 |

全量清单见 [ARCHITECTURE-ZH.md 附录 19.1](ARCHITECTURE-ZH.md#191-环境变量全量清单)。

---

## 5. 线上（本项目）怎么改

线上部署把配置分成两处：

| 文件 | 放什么 | 示例键 |
| --- | --- | --- |
| `build.sh` / `run.sh` | **敏感密钥**（内联为环境变量） | `DATABASE_URL`、`AUTH_SECRET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` |
| `execution_config.json` | **非敏感键** | `HOSTNAME`、`PORT`、`NEXT_PUBLIC_SITE_URL`、`NEXT_PUBLIC_ASSET_BASE`、`ALLOWED_ORIGINS`、`STORAGE_DRIVER` |

改完后必须**重新部署**才生效（不能用旧构建产物）。部署流程见 [ARCHITECTURE-ZH.md 第 15 章](ARCHITECTURE-ZH.md#15-部署到线上)。

---

## 6. 改完怎么验证

| 检查项 | 方法 | 期望 |
| --- | --- | --- |
| 数据库连通 | `GET /api/v1/health` | `database: up` |
| 数据库可登录 | 访问 `/admin` 用管理员登录 | 能进入仪表盘 |
| 存储可写 | 后台 `/admin/media` 上传一张小图 | 桶里出现文件，返回 URL 直接打开 200 |
| 大文件直传 | 上传一个 >9MB 的 mp4 | 成功；失败先查 CORS（见 [STORAGE.md](STORAGE.md)） |
| 类型检查 | `npm run typecheck` | 无报错 |

---

## 7. 常见错误对照

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `PrismaClientInitializationError` / provider 不匹配 | 改了 `DATABASE_URL` 没重新 `npm run db:generate` | 重新生成并重建 |
| `Access denied for user` | 数据库用户名/密码错，或主机未加白名单 | 核对连接串与数据库防火墙 |
| `ER_DATA_TOO_LONG`（MySQL） | 正文超过 `VARCHAR(191)` | 确认用的是 `schema.mysql.prisma`（长文本为 `LongText`） |
| `S3 SignatureDoesNotMatch` | 密钥错，或服务器时钟偏差 >15 分钟 | 核对密钥、同步系统时间 |
| `S3 NoSuchBucket` / 404 | `S3_REGION`/`S3_ENDPOINT` 与桶地域不匹配 | 改成桶实际地域 |
| 图片能看但传不上去 | 密钥缺少写权限（`PutObject`） | 检查子账号策略 |
| 上传大文件失败「直传存储失败」 | 桶未配置 CORS | 按 [STORAGE.md 第 4 节](STORAGE.md#4-跨域访问cors配置) 配置 |
