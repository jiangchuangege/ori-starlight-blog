# 性能与资源策略

适用版本：1.0.0。目标：首页 LCP <2.5s、公开 API p95 <500ms、列表 pageSize ≤100、Lighthouse 四项 ≥90（真实网络下记录）。

数据库使用发布状态/时间、分类、评论、音乐、日志复合索引；查询只取列表所需关系并分页。公开 RSS/资源使用 s-maxage 和 stale-while-revalidate，管理接口 no-store；变更后清除对应缓存。多实例时内存限流和缓存应替换为 Redis。

视频仅桌面加载 metadata，静音、playsinline，移动/弱网/减少动画仅 poster；上传视频建议转 H.264 720/1080p 并控制码率。音频按需加载 metadata，大文件通过 CDN Range；图片懒加载、AVIF/WebP、缩略图，首屏封面高优先级。Next 自动路由分包，管理端和编辑器不与首页共享大型编辑器包。

Nginx gzip、静态缓存、keepalive 和上传限制已配置；生产可加 Brotli、HTTP/2/3、CDN 回源。对象存储采用版本化 URL，HTML 永远 no-store 或可短缓存，避免旧 HTML 引用失效资源。

监控慢请求 >1s、慢查询 >500ms、磁盘 >80%、内存 >85%、5xx >1%。容量评估分别统计 PostgreSQL、媒体、备份和 CDN 流量；归档旧访问/审计日志，禁止无上限增长。
