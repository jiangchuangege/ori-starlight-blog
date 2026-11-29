# 部署、升级与回滚

适用版本：1.0.0；前置：Docker 24+、Docker Compose v2、可用域名与 80/443 端口。

## 部署前检查

1. `cp .env.example .env`，设置 `AUTH_SECRET`、强 `ADMIN_PASSWORD`、`POSTGRES_PASSWORD`、`NEXT_PUBLIC_SITE_URL`。
2. 确认 `.env` 权限受限且未进入 Git；检查 `docker compose config` 不输出密码到公开日志。
3. 核对 `NEXT_PUBLIC_SITE_URL` 与最终域名一致；准备持久化磁盘和异地备份位置。
4. 本地验收：`npm ci && npm run typecheck && npm test && npm run build`。

## 启动

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 web
curl -f http://localhost:8080/api/v1/health
```

web 启动顺序：PostgreSQL 健康 → Prisma migrate deploy → 幂等管理员种子 → Next.js 监听 0.0.0.0:3000。Nginx 默认映射 8080:80。上传、日志、备份、PostgreSQL 分别使用命名卷，不以容器层作为持久化。

## HTTPS

使用 Certbot 或现有证书，将 fullchain/private key 放入 `nginx/certs`。把 `nginx/https.conf.example` 中域名替换为真实域名后另存为 `conf.d/https.conf`，在 Compose nginx ports 增加 `443:443`，并将 HTTP 业务规则跳转 HTTPS。执行 `docker compose exec nginx nginx -t && docker compose exec nginx nginx -s reload`。证书有效期需纳入 30/14/7 天告警。

## 部署后验收

- 首页视频静音循环，移动设备只显示 poster；后台上传替换后前台无需重启。
- 登录、admin/editor 越权拒绝、文章创建/定时/发布/版本恢复、评论审核。
- 合法上传、伪造 MIME、超限、路径穿越、会话过期；音乐跨路由不中断。
- sitemap/robots/RSS、404、离线页、移动端、暗色、键盘导航。
- 创建备份并在隔离环境恢复；确认挂载卷和日志 requestId。

## 升级与零停机

按语义化版本构建不可变镜像。先备份数据库并确认磁盘，再运行迁移；单副本 Compose 会有短暂切换时间。零停机需至少两个 web 副本并置于负载均衡后，先启动新版本、健康通过、排空旧连接再停止旧版本。数据库变更必须向后兼容：先加字段/表，再发布应用，最后版本清理旧字段。

## 回滚

触发：健康检查失败、错误率超阈值、核心写操作异常或迁移不兼容。

```sh
docker compose ps
docker compose logs --tail=200 web
# 将部署镜像标签切回上一成功版本后：
docker compose up -d --no-deps web
curl -f http://localhost:8080/api/v1/health
```

配置回滚即恢复上一版 `.env` 并重建 web；上传卷不随应用回滚删除。数据库只在兼容旧应用时直接回滚代码，否则停止写入，从迁移前备份恢复到新实例，验证后切换。禁止为“回滚”直接删除数据库卷。

## Trae 托管

单一 Next.js Node.js 20 进程可部署为在线预览。托管包使用预生成 SQLite 种子数据库，不写部署期迁移；运行文件仅写 TMPDIR。平台临时文件不保证持久化，因此正式运营应设置外部持久化服务或使用上述 Compose。部署状态、URL 与可见性以部署工具结果为准。
