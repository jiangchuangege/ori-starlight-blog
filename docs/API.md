# REST API v1

适用版本：1.0.0。所有接口以 `/api/v1` 为前缀。管理写操作要求 HttpOnly `ori_session` 会话；`admin` 可执行全部操作，`editor` 仅可管理内容。公开读取有缓存策略，管理响应禁止缓存。

## 统一协议

成功 HTTP 2xx：

```json
{"code":0,"message":"ok","data":[],"pagination":{"page":1,"pageSize":20,"total":0,"totalPages":1},"timestamp":"2026-01-01T00:00:00.000Z","requestId":"uuid"}
```

失败使用对应 HTTP 状态且 `code` 非零：400 参数错误、401 未登录/过期、403 权限不足、404 不存在、409 冲突/重复、413 文件过大、415 类型不支持、429 请求过频、500 服务异常、503 依赖不可用。客户端必须展示 `message`，并用 `requestId` 对照服务日志。

分页使用 `page`（从 1 开始）、`pageSize`（最大 100），排序字段仅接受白名单。非法页码按默认页或返回 400，不接受任意 Prisma 排序表达式。

## 认证

| 方法 | 路径 | 权限 | 用途 |
|---|---|---|---|
| POST | `/auth/login` | 公开、限流 | `{username,password,remember}` 登录 |
| POST | `/auth/logout` | 登录 | 清除会话 |
| GET | `/auth/me` | 登录 | 当前用户 |
| POST | `/auth/password` | 登录 | 校验旧密码后修改 |

## 内容

| 方法 | 路径 | 权限 | 用途 |
|---|---|---|---|
| GET/POST | `/posts` | GET 公开；POST editor | 分页列表 / 创建文章 |
| GET/PATCH/DELETE | `/posts/:idOrSlug` | GET 公开；其余 editor | 详情 / 更新并保存版本 / 回收站 |
| POST | `/posts/bulk` | editor | 批量发布、置顶、删除 |
| POST/DELETE | `/posts/:id/like` | 公开、防重 | 点赞 / 取消，fingerprint 幂等 |
| POST | `/posts/:id/view` | 公开、限流 | 浏览计数 |
| GET/POST | `/tags`、`/categories` | GET 公开；POST editor | 标签分类 |
| PATCH/DELETE | `/tags/:id`、`/categories/:id` | editor | 更新 / 删除 |
| GET/POST | `/comments` | GET 公开已通过；POST 限流 | 评论列表 / 提交待审核评论 |
| PATCH/DELETE | `/comments/:id` | editor | 审核、回复、软删除 |
| POST | `/comments/bulk` | editor | 批量审核或删除 |
| GET/POST | `/media` | editor | 媒体列表 / multipart 上传 |
| PATCH/DELETE | `/media/:id` | editor | 重命名 / 删除 |
| GET/POST | `/music` | GET 公开启用歌曲；POST editor | 播放列表 / 新增 |
| PATCH/DELETE | `/music/:id` | editor | 更新 / 软删除 |
| POST | `/music/:id/play` | 公开 | 播放计数 |

## 站点与管理

| 方法 | 路径 | 权限 | 用途 |
|---|---|---|---|
| GET/PUT | `/settings` | 公开设置 GET；PUT admin | 获取 / 更新分组设置 |
| GET/POST | `/users` | admin | 用户列表 / 新增 |
| PATCH/DELETE | `/users/:id` | admin | 角色、状态、密码 / 禁用 |
| GET | `/logs` | admin | 审计筛选、分页；接受 export |
| GET/POST | `/backup` | admin | JSON 导出 / 校验后导入 |
| GET | `/search?q=&page=` | 公开、限流 | 全文包含搜索、高亮由客户端转义 |
| GET/POST | `/stats` | GET 公开；POST 公开限流 | 汇总 / 匿名访问事件 |
| GET | `/health` | 公开 | 存活、数据库依赖与版本 |
| GET/POST | `/public/resources/:resource` | 视资源 | 公开扩展内容、申请/留言/订阅 |
| GET/POST/PATCH/DELETE | `/admin/resources/:resource` | editor；用户类 admin | 扩展资源管理 |

扩展资源白名单：`friend-links,messages,albums,photos,timeline,projects,library,recommendations,subscribers,notifications`。未列入白名单返回 404，不转发任意模型名。

## 上传

`POST /media` 使用 `multipart/form-data`，字段 `file`。服务端独立校验声明 MIME、扩展名、文件头、字节数和类型上限；清理文件名、生成随机存储名、拒绝路径穿越。local 返回 `/api/files/<safe-path>` 或公开 URL；S3 返回配置的对象 URL。伪造 MIME、可执行文件、超限文件返回 4xx，不产生数据库记录。多文件由客户端逐个上传并显示独立进度。

## 失败与重试

GET 网络超时可指数退避重试；登录、评论、点赞、导入不得盲目重复。写操作在服务端做唯一约束、事务或幂等校验；冲突返回 409。会话过期返回 401，管理端跳登录并保留目标路径；权限不足返回 403，不依赖按钮隐藏。备份导入失败整体回滚，不保留部分写入。

## 冒烟与 OpenAPI

`npm run test:smoke` 覆盖首页、文章、音乐、设置、健康、RSS、sitemap、robots 与匿名权限拒绝。`tests/e2e` 覆盖关键页面和移动端。当前版本以本文和 `tests/` 为规范；可用 TypeScript/Zod schema 生成 OpenAPI 3.1，再经 `@openapitools/openapi-generator-cli` 生成客户端 SDK。
