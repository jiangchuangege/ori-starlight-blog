# 多数据库 + Redis 持久化与优化 实施方案

## 仓库调研结论

当前架构（已确认）：

- **数据库层** `src/lib/db.ts`：单例 `PrismaClient`，provider 在**构建时**由 `prisma generate` 绑定。线上构建用 `prisma/schema.prisma`（sqlite，打包 `blog.db`）；docker 路径用 `prisma/schema.postgresql.prisma` + 启动时 `prisma migrate deploy`。
- **运行时建表** `scripts/runtime-migrate.cjs`：**仅支持 SQLite**（依赖 `sqlite_master` / `PRAGMA`）。
- **限流** `src/lib/security.ts`：进程内 `Map<string, Bucket>`。多实例下各实例独立计数 → 限流形同虚设。
- **设置缓存** `src/lib/settings.ts`：进程内变量 + 30s TTL。多实例下改一处设置，其它实例最长 30s 才一致。
- **会话** `src/lib/auth.ts`：无状态 JWT，但每次 `getSession()` 都查库取用户 → 每个鉴权请求一次 DB 查询。
- **调度器** `src/lib/scheduler.ts`：进程内 `lastRun`/`running` 去重。多实例下每个实例都会触发 → 定时文章存在**重复发布**风险（正确性 bug）。
- **对象存储** `src/lib/storage.ts`：已完整支持 `STORAGE_DRIVER=s3`，`@aws-sdk` 依赖齐全，R2/S3 可直接用。
- **Redis**：`.env.example` 已预留 `REDIS_URL=`，但 `src/` 中**没有任何代码使用**。
- **可移植性**：`src/` 中**无原生 SQL**（`$queryRaw`/`$executeRaw` 零命中），schema 中**无 `@db.` 专属类型注解**，模型定义可原样跨 provider。

约束：Prisma 客户端在生成时绑定单一 provider，**无法在运行时用一个客户端切换 provider**。因此采用「构建时按配置选择 schema」——用户只改环境变量，不改业务代码，即"用 mysql 就配置 mysql，用 pg 就配置 pg"。

## 目标

1. **多数据库支持**：SQLite / PostgreSQL / MySQL 三选一，由 `DATABASE_URL`（前缀自动识别）或 `DB_PROVIDER` 决定，业务代码零改动。
2. **Redis 支持**：`REDIS_URL` 配置后自动启用；未配置或连接失败时**优雅降级**到内存实现，不影响功能。
3. **持久化**：外置数据库 + S3 上传，重启/重新部署不丢数据。
4. **优化**：共享缓存（设置/会话/搜索/统计）、分布式限流、调度器分布式锁，降 DB 负载并修多实例正确性问题。

## 文件与模块

### 新增
- `prisma/schema.mysql.prisma`：复制 `schema.postgresql.prisma` 的 38 个模型，`provider` 改为 `mysql`。用 `prisma validate` 校验。
- `src/lib/redis.ts`：**唯一**的 Redis 客户端入口（单例 + 懒连接 + 失败降级返回 null）。全局复用，禁止各处新建连接池（呼应经验教训）。
- `src/lib/cache.ts`：统一缓存抽象 `get/set/del`，带 TTL。有 Redis 走 Redis，否则走内存 TTL Map（带容量上限 + 定期清扫）。
- `scripts/select-schema.mjs`：读取 `DATABASE_URL` / `DB_PROVIDER`，输出应使用的 schema 路径（`mysql://`→mysql、`postgresql://`→pg、`file:`→sqlite），供 build.sh 调用。
- `scripts/ensure-db.mjs`：运行时建表/同步。sqlite → 复用 `runtime-migrate.cjs`；pg/mysql → 执行 `prisma db push --schema <选中> --skip-generate`（跨 provider、幂等、无迁移文件维护负担；遇到破坏性变更会安全报错而非丢数据）。

### 修改
- `package.json`：加依赖 `ioredis`；`build`/`build:postgres`/`start` 脚本接入 provider 选择与 ensure-db。
- `src/lib/security.ts`：`rateLimit` 改用 `cache.ts`（Redis 下为 `INCR`+`EXPIRE` 固定窗口），多实例计数一致。
- `src/lib/settings.ts`：进程内 `cache` 替换为 `cache.ts`，`updateSetting`/`clearSettingsCache` 走共享删除 → 多实例立即一致。
- `src/lib/auth.ts`：`getSession()` 的用户查询加短 TTL 缓存（key 含用户 id + 版本戳）；登出/改密/改角色时失效。
- `src/lib/scheduler.ts`：用 Redis 分布式锁（`SET key value NX EX`）保证同一时刻只有一个实例执行定时任务，修重复发布；无 Redis 时退化为现有进程内去重。
- 搜索/统计接口（`src/app/api/v1/search` 及统计相关 route）：接入 `cache.ts`，TTL 取 settings 中的 `searchCacheSeconds`/`statsCacheSeconds`。
- `build.sh`：用 `select-schema.mjs` 选 schema → `prisma generate --schema <选中>`；不再硬编码 sqlite。
- `run.sh` / `docker-entrypoint.sh`：启动前执行 `ensure-db.mjs` 同步表结构。
- `.env.example`：补全 `DB_PROVIDER`、`REDIS_URL`、R2/S3 各变量说明。

## 实施步骤（按依赖顺序）

1. **加 MySQL schema**：创建 `schema.mysql.prisma`，`npx prisma validate --schema prisma/schema.mysql.prisma` 通过。
2. **provider 选择器**：写 `select-schema.mjs` 并在 `build.sh`/`package.json` 接入，本地 `npm run build` 验证能按 `DATABASE_URL` 生成对应客户端。
3. **运行时建表统一**：写 `ensure-db.mjs`，接入 `run.sh`/`docker-entrypoint.sh`；本地分别用 sqlite 与一个临时 pg（docker compose 已有）验证建表。
4. **Redis 客户端 + 缓存抽象**：新增 `redis.ts`、`cache.ts`，写一个最小自测脚本验证有/无 `REDIS_URL` 两种路径都能 get/set/del 且 TTL 生效。
5. **限流接入缓存**：改 `security.ts`，保持函数签名不变（`rateLimit`/`enforceRateLimit`），验证计数与降级。
6. **设置缓存迁移**：改 `settings.ts`，验证读写与跨进程失效。
7. **会话用户缓存**：改 `auth.ts`，加失效钩子（登出、密码修改、角色变更处调用 `cache.del`）。
8. **调度器分布式锁**：改 `scheduler.ts`，验证无 Redis 时行为不变。
9. **搜索/统计缓存**：接入 `cache.ts`，TTL 读 settings。
10. **依赖与脚本**：`npm install ioredis`，更新 `.env.example` 与 README 持久化段落。
11. **部署验证**：准备好外部 PG/MySQL + R2 凭证后，按持久化配置重新部署，线上验证数据库连接、上传、图片显示、限流、定时发布正常。

## 依赖与注意事项

- Prisma 客户端构建时绑定 provider → **切换数据库需要重新构建部署**（不能运行时热切换）。这是 Prisma 的固有限制，非本方案引入。
- `prisma db push` 不维护迁移历史；若后续需要精细版本化迁移，可为每个 provider 单独生成 `prisma/migrations/<provider>/`。当前以"配置即用"为优先。
- Redis 为**可选增强**：未配置 `REDIS_URL` 时全部功能退化为内存实现，站点正常运行，只是不具备多实例一致性。
- 持久化仍需用户提供**外部** PostgreSQL/MySQL + S3 兼容存储（平台不开通托管服务）。
- 会话缓存用 JWT 的 `jti` 或用户 `updatedAt` 做版本戳，确保改密/改角色后旧缓存即时失效。
- `ioredis` 兼容 Redis 6+ 及绝大多数 Redis 兼容服务（含腾讯云/阿里云 Redis、Upstash 等）。

## 验证

- `npx prisma validate --schema prisma/schema.mysql.prisma` 通过。
- 本地 `DATABASE_URL=file:./blog.db npm run build` 与 `DATABASE_URL=postgresql://... npm run build` 均成功生成客户端并启动。
- 用 docker compose 起一个临时 mysql：`ensure-db.mjs` 能建表，应用能连、能读写。
- 缓存自测：设/不设 `REDIS_URL` 时 `cache.ts` 均正确 get/set/del/TTL。
- 限流：同一 key 在两个进程（模拟多实例）下计数合并正确；无 Redis 时单进程行为不变。
- 线上（部署后）：`/api/v1/health` 显示数据库 up；上传一张图走 S3 且前台能显示；改一处设置另一请求立即读到新值；定时文章只发布一次。

## 风险与处理

- **MySQL schema 兼容**：模型无 `@db.` 注解、无原生 SQL，预计零改动；若 `prisma validate` 报某个字段类型在 mysql 不支持，逐个加 `@db.` 注解适配（风险低）。
- **`db push` 在已有数据的库上**：本应用 schema 变更加性为主，`db push` 不加 `--accept-data-loss` 时遇破坏性变更会安全失败，不会丢数据。
- **Redis 连接失败拖慢请求**：`redis.ts` 懒连接 + 失败快速降级，`cache.ts` 捕获异常后走内存，绝不阻塞请求（设短超时）。
- **部署密钥**：`DATABASE_URL`、`S3_SECRET_ACCESS_KEY`、`AUTH_SECRET` 为敏感值，放 `build.sh`/`run.sh` 导出，不进 `execution_config`（平台会拒），与现有做法一致。
- **范围控制**：本方案不改业务逻辑、不改前端 UI，仅改基础设施层（DB 选择、缓存、限流、调度锁）。
