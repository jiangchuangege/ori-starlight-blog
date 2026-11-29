export const resourceSlugs = ["friend-links", "messages", "albums", "photos", "timeline", "projects", "library", "recommendations", "subscribers", "notifications", "series", "redirects", "reports", "tasks", "comment-policy"] as const;
export type ResourceSlug = typeof resourceSlugs[number];
export type ResourceFieldType = "text" | "textarea" | "url" | "email" | "number" | "boolean" | "select" | "datetime" | "color" | "json" | "image" | "reference";
export interface ResourceField {
  key: string; label: string; type: ResourceFieldType; required?: boolean; placeholder?: string; help?: string;
  defaultValue?: unknown; options?: Array<{ label: string; value: string }>; reference?: ResourceSlug; min?: number; max?: number; step?: number;
}
export interface ResourceConfig {
  slug: ResourceSlug; title: string; itemName: string; description: string; primaryKey: string; fields: ResourceField[];
  columns: Array<{ key: string; label: string; type?: ResourceFieldType }>; statusField?: "status" | "enabled";
  moderation?: boolean; notification?: boolean;
}
const statusOptions = [{ label: "待审核", value: "pending" }, { label: "已通过", value: "approved" }, { label: "已拒绝", value: "rejected" }];
const sortField: ResourceField = { key: "sort", label: "排序值", type: "number", defaultValue: 0, step: 1, help: "数值越小越靠前" };

export const resourceConfigs: Record<ResourceSlug, ResourceConfig> = {
  "friend-links": {
    slug: "friend-links", title: "友情链接", itemName: "友链", description: "审核友链申请，维护站点信息与展示顺序。", primaryKey: "name", statusField: "status", moderation: true,
    columns: [{ key: "name", label: "站点" }, { key: "url", label: "链接", type: "url" }, { key: "category", label: "分组" }, { key: "sort", label: "排序" }],
    fields: [
      { key: "name", label: "站点名称", type: "text", required: true, defaultValue: "" }, { key: "url", label: "站点链接", type: "url", required: true, defaultValue: "" },
      { key: "avatar", label: "站点头像", type: "image", defaultValue: "" }, { key: "email", label: "联系邮箱", type: "email", defaultValue: "" },
      { key: "description", label: "站点描述", type: "textarea", defaultValue: "" }, { key: "category", label: "分组", type: "select", defaultValue: "friends", options: [{ label: "友情链接", value: "friends" }, { label: "推荐站点", value: "recommended" }, { label: "合作伙伴", value: "partners" }] },
      { key: "status", label: "审核状态", type: "select", defaultValue: "pending", options: statusOptions }, sortField,
    ],
  },
  messages: {
    slug: "messages", title: "留言管理", itemName: "留言", description: "审核访客留言、查看联系信息并维护讨论状态。", primaryKey: "nickname", statusField: "status", moderation: true,
    columns: [{ key: "nickname", label: "访客" }, { key: "content", label: "留言内容" }, { key: "email", label: "邮箱" }, { key: "ip", label: "IP" }],
    fields: [
      { key: "nickname", label: "昵称", type: "text", required: true, defaultValue: "" }, { key: "email", label: "邮箱", type: "email", required: true, defaultValue: "" },
      { key: "content", label: "留言内容", type: "textarea", required: true, defaultValue: "" }, { key: "status", label: "审核状态", type: "select", defaultValue: "pending", options: statusOptions },
      { key: "parentId", label: "父留言 ID", type: "text", defaultValue: "", help: "用于回复关联，通常无需修改" },
    ],
  },
  albums: {
    slug: "albums", title: "相册管理", itemName: "相册", description: "创建相册并维护封面、描述和展示顺序。", primaryKey: "title",
    columns: [{ key: "title", label: "相册" }, { key: "cover", label: "封面", type: "image" }, { key: "slug", label: "标识" }, { key: "sort", label: "排序" }],
    fields: [{ key: "title", label: "相册标题", type: "text", required: true, defaultValue: "" }, { key: "slug", label: "唯一标识", type: "text", required: true, defaultValue: "" }, { key: "description", label: "相册描述", type: "textarea", defaultValue: "" }, { key: "cover", label: "封面", type: "image", defaultValue: "" }, sortField],
  },
  photos: {
    slug: "photos", title: "照片管理", itemName: "照片", description: "维护照片、缩略图、所属相册和展示顺序。", primaryKey: "title",
    columns: [{ key: "url", label: "照片", type: "image" }, { key: "title", label: "标题" }, { key: "albumId", label: "相册 ID" }, { key: "sort", label: "排序" }],
    fields: [{ key: "url", label: "原始照片", type: "image", required: true, defaultValue: "" }, { key: "thumbnail", label: "缩略图", type: "image", defaultValue: "" }, { key: "title", label: "照片标题", type: "text", defaultValue: "" }, { key: "albumId", label: "所属相册", type: "reference", reference: "albums", defaultValue: "" }, { key: "description", label: "照片描述", type: "textarea", defaultValue: "" }, sortField],
  },
  timeline: {
    slug: "timeline", title: "时间线", itemName: "事件", description: "记录站点与生活中的重要时刻。", primaryKey: "title",
    columns: [{ key: "date", label: "日期", type: "datetime" }, { key: "title", label: "事件" }, { key: "type", label: "类型" }, { key: "sort", label: "排序" }],
    fields: [{ key: "title", label: "事件标题", type: "text", required: true, defaultValue: "" }, { key: "date", label: "发生时间", type: "datetime", required: true, defaultValue: "" }, { key: "description", label: "事件描述", type: "textarea", defaultValue: "" }, { key: "type", label: "事件类型", type: "select", defaultValue: "life", options: [{ label: "生活", value: "life" }, { label: "站点", value: "site" }, { label: "创作", value: "creation" }, { label: "里程碑", value: "milestone" }] }, { key: "icon", label: "Lucide 图标名", type: "text", defaultValue: "sparkles", placeholder: "sparkles" }, { key: "color", label: "标识颜色", type: "color", defaultValue: "#8b5cf6" }, sortField],
  },
  projects: {
    slug: "projects", title: "项目管理", itemName: "项目", description: "展示个人项目、技术栈、链接与发布状态。", primaryKey: "name", statusField: "status",
    columns: [{ key: "name", label: "项目" }, { key: "techStack", label: "技术栈", type: "json" }, { key: "url", label: "访问链接", type: "url" }, { key: "sort", label: "排序" }],
    fields: [{ key: "name", label: "项目名称", type: "text", required: true, defaultValue: "" }, { key: "slug", label: "唯一标识", type: "text", required: true, defaultValue: "" }, { key: "description", label: "项目描述", type: "textarea", required: true, defaultValue: "" }, { key: "screenshot", label: "项目截图", type: "image", defaultValue: "" }, { key: "techStack", label: "技术栈", type: "json", defaultValue: "[]", help: "JSON 数组，例如 [\"Next.js\", \"Prisma\"]" }, { key: "url", label: "在线地址", type: "url", defaultValue: "" }, { key: "repository", label: "代码仓库", type: "url", defaultValue: "" }, { key: "status", label: "项目状态", type: "select", defaultValue: "active", options: [{ label: "进行中", value: "active" }, { label: "已完成", value: "completed" }, { label: "已归档", value: "archived" }, { label: "已停用", value: "disabled" }] }, sortField],
  },
  library: {
    slug: "library", title: "馆藏管理", itemName: "馆藏", description: "记录书籍、影视、游戏等阅读观看体验与评分。", primaryKey: "title", statusField: "status",
    columns: [{ key: "title", label: "标题" }, { key: "kind", label: "类型" }, { key: "rating", label: "评分" }, { key: "status", label: "状态" }],
    fields: [{ key: "title", label: "标题", type: "text", required: true, defaultValue: "" }, { key: "kind", label: "馆藏类型", type: "select", defaultValue: "book", options: [{ label: "书籍", value: "book" }, { label: "电影", value: "movie" }, { label: "剧集", value: "series" }, { label: "动画", value: "anime" }, { label: "游戏", value: "game" }, { label: "音乐", value: "music" }] }, { key: "cover", label: "封面", type: "image", defaultValue: "" }, { key: "rating", label: "个人评分", type: "number", defaultValue: 0, min: 0, max: 5, step: 0.1 }, { key: "status", label: "完成状态", type: "select", defaultValue: "completed", options: [{ label: "进行中", value: "in_progress" }, { label: "已完成", value: "completed" }, { label: "想体验", value: "planned" }, { label: "已搁置", value: "dropped" }] }, { key: "tags", label: "标签", type: "json", defaultValue: "[]", help: "JSON 数组，例如 [\"科幻\", \"治愈\"]" }, { key: "review", label: "评价", type: "textarea", defaultValue: "" }, sortField],
  },
  recommendations: {
    slug: "recommendations", title: "推荐管理", itemName: "推荐", description: "维护值得分享的网站、工具和内容，并控制启停。", primaryKey: "title", statusField: "enabled",
    columns: [{ key: "title", label: "推荐" }, { key: "url", label: "链接", type: "url" }, { key: "category", label: "分类" }, { key: "sort", label: "排序" }],
    fields: [{ key: "title", label: "推荐标题", type: "text", required: true, defaultValue: "" }, { key: "url", label: "推荐链接", type: "url", required: true, defaultValue: "" }, { key: "category", label: "推荐分类", type: "select", defaultValue: "website", options: [{ label: "网站", value: "website" }, { label: "工具", value: "tool" }, { label: "文章", value: "article" }, { label: "创作者", value: "creator" }] }, { key: "reason", label: "推荐理由", type: "textarea", defaultValue: "" }, { key: "enabled", label: "启用推荐", type: "boolean", defaultValue: true }, sortField],
  },
  subscribers: {
    slug: "subscribers", title: "订阅用户", itemName: "订阅者", description: "管理邮件订阅状态；订阅令牌由服务端安全生成。", primaryKey: "email", statusField: "status",
    columns: [{ key: "email", label: "邮箱" }, { key: "createdAt", label: "订阅时间", type: "datetime" }, { key: "updatedAt", label: "更新时间", type: "datetime" }],
    fields: [{ key: "email", label: "订阅邮箱", type: "email", required: true, defaultValue: "" }, { key: "status", label: "订阅状态", type: "select", defaultValue: "pending", options: [{ label: "待确认", value: "pending" }, { label: "已订阅", value: "approved" }, { label: "已退订", value: "unsubscribed" }] }],
  },
  notifications: {
    slug: "notifications", title: "通知中心", itemName: "通知", description: "创建系统通知并维护已读状态和目标用户。", primaryKey: "title", notification: true,
    columns: [{ key: "title", label: "通知" }, { key: "type", label: "类型" }, { key: "readAt", label: "阅读时间", type: "datetime" }, { key: "userId", label: "用户 ID" }],
    fields: [{ key: "title", label: "通知标题", type: "text", required: true, defaultValue: "" }, { key: "content", label: "通知内容", type: "textarea", required: true, defaultValue: "" }, { key: "type", label: "通知类型", type: "select", defaultValue: "system", options: [{ label: "系统通知", value: "system" }, { label: "评论回复", value: "comment" }, { label: "内容更新", value: "content" }, { label: "安全提醒", value: "security" }] }, { key: "userId", label: "目标用户 ID", type: "text", defaultValue: "", help: "留空可表示全站通知（由服务端策略决定）" }, { key: "readAt", label: "阅读时间", type: "datetime", defaultValue: "" }],
  },
  series: {
    slug: "series", title: "系列专题", itemName: "系列", description: "组织连载与专题，设置封面、排序和独立 SEO。", primaryKey: "title",
    columns: [{ key: "title", label: "系列" }, { key: "cover", label: "封面", type: "image" }, { key: "slug", label: "标识" }, { key: "sort", label: "排序" }],
    fields: [{ key: "title", label: "系列标题", type: "text", required: true, defaultValue: "" }, { key: "slug", label: "唯一标识", type: "text", required: true, defaultValue: "" }, { key: "description", label: "系列简介", type: "textarea", defaultValue: "" }, { key: "cover", label: "系列封面", type: "image", defaultValue: "" }, { key: "seoTitle", label: "SEO 标题", type: "text", defaultValue: "" }, { key: "seoDescription", label: "SEO 描述", type: "textarea", defaultValue: "" }, sortField],
  },
  redirects: {
    slug: "redirects", title: "Slug 重定向", itemName: "重定向", description: "查看文章改名后生成的 301 记录，也可手动补充旧链接。", primaryKey: "oldSlug",
    columns: [{ key: "oldSlug", label: "旧 Slug" }, { key: "postId", label: "目标文章 ID" }, { key: "createdAt", label: "创建时间", type: "datetime" }],
    fields: [{ key: "oldSlug", label: "旧 Slug", type: "text", required: true, defaultValue: "" }, { key: "postId", label: "目标文章 ID", type: "text", required: true, defaultValue: "" }],
  },
  reports: {
    slug: "reports", title: "举报处理", itemName: "举报", description: "处理文章、评论和留言举报，记录驳回或封禁备注。", primaryKey: "reason", statusField: "status",
    columns: [{ key: "targetType", label: "来源类型" }, { key: "targetId", label: "来源 ID" }, { key: "reason", label: "举报原因" }, { key: "status", label: "状态" }],
    fields: [{ key: "targetType", label: "来源类型", type: "select", required: true, defaultValue: "Comment", options: [{ label: "文章", value: "Post" }, { label: "评论", value: "Comment" }, { label: "留言", value: "GuestMessage" }] }, { key: "targetId", label: "来源 ID", type: "text", required: true, defaultValue: "" }, { key: "reason", label: "举报原因", type: "textarea", required: true, defaultValue: "" }, { key: "reporterEmail", label: "举报人邮箱", type: "email", defaultValue: "" }, { key: "status", label: "处理状态", type: "select", defaultValue: "pending", options: [{ label: "待处理", value: "pending" }, { label: "已处理", value: "resolved" }, { label: "已驳回", value: "rejected" }] }, { key: "note", label: "处理备注", type: "textarea", defaultValue: "" }],
  },
  tasks: {
    slug: "tasks", title: "任务与队列", itemName: "任务", description: "查看定时发布、备份、索引和文件处理任务状态与失败原因。", primaryKey: "type", statusField: "status",
    columns: [{ key: "type", label: "任务类型" }, { key: "status", label: "状态" }, { key: "attempts", label: "尝试次数" }, { key: "runAt", label: "执行时间", type: "datetime" }],
    fields: [{ key: "type", label: "任务类型", type: "text", required: true, defaultValue: "" }, { key: "status", label: "任务状态", type: "select", defaultValue: "queued", options: [{ label: "排队中", value: "queued" }, { label: "执行中", value: "running" }, { label: "已完成", value: "completed" }, { label: "失败", value: "failed" }] }, { key: "detail", label: "任务详情", type: "json", defaultValue: "{}" }, { key: "runAt", label: "执行时间", type: "datetime", defaultValue: "" }],
  },
  "comment-policy": {
    slug: "comment-policy", title: "评论安全策略", itemName: "规则",
    description: "命中规则的评论会被直接拒绝或强制进入待审核；优先级数值越小越先生效，只对非管理员提交生效。",
    primaryKey: "name", statusField: "enabled",
    columns: [{ key: "name", label: "规则名称" }, { key: "kind", label: "匹配方式" }, { key: "pattern", label: "匹配内容" }, { key: "action", label: "命中动作" }, { key: "hits", label: "命中次数", type: "number" }, { key: "priority", label: "优先级" }],
    fields: [
      { key: "name", label: "规则名称", type: "text", required: true, defaultValue: "", placeholder: "如：广告刷屏关键词" },
      { key: "kind", label: "匹配方式", type: "select", defaultValue: "keyword", options: [{ label: "关键词包含（多个用 | 分隔）", value: "keyword" }, { label: "正则表达式", value: "regex" }] },
      { key: "pattern", label: "匹配内容", type: "text", required: true, defaultValue: "", placeholder: "代购|加微信|返利|刷单" },
      { key: "action", label: "命中动作", type: "select", defaultValue: "reject", options: [{ label: "直接拒绝（返回错误）", value: "reject" }, { label: "强制待审核", value: "pending" }] },
      { key: "priority", label: "优先级", type: "number", defaultValue: 100, min: 0, max: 10000, step: 1, help: "数值越小越先生效，同类规则建议 10 / 50 / 100 分档" },
      { key: "enabled", label: "启用此规则", type: "boolean", defaultValue: true, help: "启用后立即对新提交的评论生效" },
    ],
  },
};

export function getResourceConfig(value: string): ResourceConfig | null {
  return (resourceSlugs as readonly string[]).includes(value) ? resourceConfigs[value as ResourceSlug] : null;
}
