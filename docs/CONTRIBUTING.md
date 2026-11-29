# 贡献指南

使用 Node.js 20，从 main 新建 `feat/*` 或 `fix/*` 分支。提交采用 Conventional Commits（feat/fix/docs/test/chore/refactor）。变更前阅读 schema 和 API 协议；公共逻辑放服务层，不在路由重复实现；不引入无环境变量说明的配置。

PR 必须通过 typecheck、unit、build，并按变更运行 smoke/e2e；数据库变更附迁移、回滚和种子影响；上传/认证变更附权限和安全测试；UI 附桌面/移动截图、键盘和减少动画验证。禁止提交 `.env`、真实备份、密钥或大型本地产物。

代码审查关注：服务端权限、输入白名单、事务/幂等、日志脱敏、空/错误状态、响应式、文档与实现一致。合并使用 squash，发布遵循 semver 并更新 CHANGELOG。

行为准则：尊重不同背景与经验，禁止骚扰、歧视和人身攻击；讨论聚焦证据与代码。项目采用 MIT 许可证，第三方素材遵循其原许可。
