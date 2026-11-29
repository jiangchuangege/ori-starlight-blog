# 架构、边界与扩展

适用版本：1.0.0。

## 模块边界

展示层为 App Router 页面与客户端组件；接口层为 `/api/v1` Route Handlers，负责认证、Origin、限流、Zod 和统一响应；服务层处理文章、评论、媒体、音乐、设置、备份和审计；数据访问只通过 Prisma；基础设施为 JWT、日志、本地/S3 存储。前端不得信任角色按钮，服务端不信任 MIME/隐藏字段。

## 状态与异常

认证：无会话 → 有效/过期/禁用；过期清 Cookie，禁用立即 401。文章：draft → scheduled → published ↔ withdrawn → trash；非法定时时间 400，更新事务保存版本。评论：pending → approved/rejected，删除软标记。上传：客户端 uploading → 校验/处理 → success/error → soft deleted；任何数据库写失败需清理已存文件，任何文件失败不得留下媒体记录。

播放器：idle → loading → playing/paused → error；error 可重试/切歌，空列表显示内置 Ori 曲目或空状态。备份：validating → importing → committed/rolled back；损坏文件不进入 importing。维护模式由 admin 设置，公开页面显示维护提示，健康接口仍可用。

## 幂等与事务

PostLike 唯一 `(postId,fingerprint)`；评论按频率与会话内容防重复；Subscriber email/token 唯一；上传 checksum 索引用于识别重复；文章标签、多表发布、评论审核和备份导入在事务内执行。批量操作返回逐项结果，客户端只重试失败项。定时任务需数据库锁/唯一执行键，防多实例重复。

## 边界策略

空列表显示可行动空状态；分页页码为有限正整数并限制页大小；搜索空词不查询，超长截断或 400；所有输入按字段长度限制，React 转义 HTML/脚本，Prisma 处理 SQL 字符。重复 slug/email 返回 409；用户禁用/令牌过期 401；非法排序 400；嵌套评论限制展示深度；超深树不递归无界展开。网络中断保留本地草稿，媒体/音乐允许重试，备份失败回滚。磁盘不足返回 507/500 并告警，不假装成功。

## 可选扩展

主题包只声明 token 与入口，默认 starlight；插件默认禁用并声明权限/hooks，服务端审核后注册，禁止客户端任意执行。队列可承载邮件、压缩、转码、索引、备份，使用 Redis/BullMQ 或独立任务服务，失败指数退避并进入死信。WebSocket 默认关闭，通知轮询降级；GraphQL 默认关闭。对象存储通过 STORAGE_DRIVER=s3 切换，CDN 使用版本化资源。

多环境共享代码，development 使用 SQLite，staging/production 使用 PostgreSQL；敏感配置只在环境。API 以 `/api/v1` 版本化，新增字段保持兼容，废弃字段先通知再于下一主版本移除。
