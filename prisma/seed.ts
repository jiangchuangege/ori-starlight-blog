import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const production = process.env.NODE_ENV === "production";
const adminPassword = process.env.ADMIN_PASSWORD || (production ? "" : "ChangeMe_123456");
const editorPassword = process.env.EDITOR_PASSWORD || (production ? "" : "Editor_123456");
if (!adminPassword || adminPassword.length < 12) throw new Error("ADMIN_PASSWORD 至少需要 12 位，生产环境必须显式配置");
if (!editorPassword || editorPassword.length < 12) throw new Error("EDITOR_PASSWORD 至少需要 12 位，生产环境必须显式配置");

const settings: Record<string, string> = {
  siteName: "星屿日志", tagline: "在星光与森林之间，记录代码、文字与热爱。",
  siteDescription: "一座收藏创作、生活与微光的个人数字花园。", siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "",
  siteLogo: "/icons/icon.svg", siteKeywords: "二次元,博客,创作,编程,生活", defaultLanguage: "zh-CN",
  heroTitle: "追逐星光，记录热爱", heroSubtitle: "欢迎来到星屿，愿每一次停留都有新的发现",
  backgroundVideo: "/videos/bg.mp4", backgroundPoster: "/images/poster.jpg", mobilePoster: "/images/poster-mobile.jpg", themeColor: "#8b5cf6",
  socialGithub: "https://github.com/", socialTwitter: "", socialBilibili: "", socialEmail: "hello@example.com", socialRss: "/rss.xml",
  footerText: "以文字与代码，收藏每一束微光。", copyright: "© 星屿日志", icp: "", policeIcp: "",
  playerEnabled: "true", defaultVolume: "0.65", playerAutoplay: "false", playerRandom: "false",
  commentsEnabled: "true", commentApproval: "true", messagesEnabled: "true", searchEnabled: "true", likesEnabled: "true", subscribeEnabled: "true", musicEnabled: "true",
  seoTitle: "星屿日志 · 在星光与代码之间", seoDescription: "记录 Web 开发、二次元文化与温柔生活的个人博客。", seoKeywords: "星屿日志,技术博客,二次元", seoRobots: "index,follow", sitemapEnabled: "true",
  analyticsCode: "", maintenanceMode: "false", maintenanceMessage: "星屿正在整备星光，请稍后再来。", maintenanceAllowSearchEngines: "false",
};

const categories = [
  { name: "技术手记", slug: "technology", description: "可复现的工程实践、架构权衡与排错记录。", sort: 1 },
  { name: "创作方法", slug: "creation", description: "写作、视觉与交互如何共同讲述一个故事。", sort: 2 },
  { name: "数字花园", slug: "garden", description: "持续生长的知识、工具与个人站点。", sort: 3 },
  { name: "生活切片", slug: "life", description: "旅途、光影以及值得珍藏的普通日子。", sort: 4 },
];
const tags = [
  ["Next.js", "nextjs"], ["TypeScript", "typescript"], ["Prisma", "prisma"], ["交互设计", "interaction"],
  ["音乐", "music"], ["写作", "writing"], ["摄影", "photography"], ["运维", "operations"],
].map(([name, slug], index) => ({ name, slug, sort: index + 1, description: `${name}相关的实践与思考` }));

const posts = [
  {
    title: "在 Next.js 15 中搭建可维护的内容接口", slug: "nextjs-15-content-api", category: "technology", tags: ["nextjs", "typescript"], cover: "/images/post-1.jpg", publishedAt: "2026-10-06T08:00:00.000Z",
    excerpt: "从统一响应、输入校验到权限边界，梳理一套不会在需求增长后迅速失控的 Route Handler 设计。",
    content: [
      "# 在 Next.js 15 中搭建可维护的内容接口", "",
      "接口真正难维护的部分，通常不是把数据库记录转换成 JSON，而是让每个入口共享同一套错误语义、权限判断和审计约束。本文以内容系统为例，给出一个能持续扩展的拆分方式。", "",
      "## 先约定响应，再实现业务", "",
      "所有端点都返回 `code`、`message`、`data` 和 `requestId`。列表数据放在 `data.items`，分页信息放在顶层 `pagination`，客户端便无需猜测每条路由的形状。异常只在一个边界序列化，业务代码不重复拼错误响应。", "",
      "```ts", "type Page = { page: number; pageSize: number };", "export function toSkip({ page, pageSize }: Page) {", "  return (Math.max(1, page) - 1) * Math.min(100, pageSize);", "}", "```", "",
      "这里的页面上限不是随意数字：它同时限制数据库工作量与响应体大小。校验应尽可能靠近入口，业务层只接收已经解析完成的数据。", "",
      "## 权限不是隐藏按钮", "",
      "后台隐藏入口只是一种视觉反馈。真正的权限检查必须发生在每次读取和写入之前；公开文章与管理草稿则应使用不同的查询条件，避免只靠客户端传入 `status` 决定可见范围。", "",
      "- [x] 会话 Cookie 使用 HttpOnly 与 SameSite", "- [x] 写操作检查 Origin", "- [x] 每次内容变更写入审计日志", "- [ ] 为关键端点补充并发与回归测试", "",
      "最后把数据查询、内容计算和 HTTP 适配分别放置。这样即使未来从 SQLite 切换到 PostgreSQL，路由层也不需要知道底层差异。",
    ].join("\n"),
  },
  {
    title: "让界面拥有呼吸：二次元场景的动效节奏", slug: "anime-interface-motion-rhythm", category: "creation", tags: ["interaction"], cover: "/images/post-2.jpg", publishedAt: "2026-10-12T09:30:00.000Z",
    excerpt: "动效不是元素的随意移动，而是帮助读者理解层级、方向与反馈的时间设计。",
    content: [
      "# 让界面拥有呼吸：二次元场景的动效节奏", "",
      "森林背景、微光粒子与玻璃面板很容易同时争夺注意力。我的原则是：背景负责氛围，正文负责阅读，交互动效负责解释因果。三者必须在不同的时间尺度上运动。", "",
      "## 用时长区分信息层级", "",
      "按钮反馈可以在 120–180ms 内完成，卡片入场约 240ms，页面级转场则控制在 400ms 左右。持续漂移的背景应足够缓慢，并且不能改变文字区域的布局。", "",
      "对于一个从透明到可见、同时向上位移的元素，可以把进度记为 $t\\in[0,1]$，使用缓出曲线：", "",
      "$$E(t)=1-(1-t)^3$$", "",
      "透明度取 $E(t)$，位移取 $24(1-E(t))$ 像素。位移随速度一起衰减，比线性移动更自然，也不会在结束时突然停住。", "",
      "| 场景 | 建议时长 | 主要目的 |", "| --- | ---: | --- |", "| 悬停反馈 | 120ms | 确认可交互 |", "| 卡片进入 | 240ms | 建立层级 |", "| 页面转场 | 400ms | 保持空间连续性 |", "",
      "可访问性不是最后附加的开关。检测到 `prefers-reduced-motion` 后，应取消视差与循环漂浮，只保留必要的透明度反馈。真正精致的体验，也尊重不想观看运动的人。",
    ].join("\n"),
  },
  {
    title: "把博客当作数字花园，而不是文章仓库", slug: "blog-as-a-digital-garden", category: "garden", tags: ["writing", "nextjs"], cover: "/images/post-3.jpg", publishedAt: "2026-10-20T06:20:00.000Z",
    excerpt: "通过分类、标签、时间线和书影游记录，让旧内容持续产生新的连接。",
    content: [
      "# 把博客当作数字花园，而不是文章仓库", "",
      "按发布时间排列的文章列表适合浏览新内容，却不擅长呈现长期兴趣。数字花园更像一组彼此连通的小径：一篇文章可以通向一个项目、一本书，也可以在未来被重新修订。", "",
      "## 三种结构各自回答一个问题", "",
      "分类回答“这篇内容属于哪里”，标签回答“它与哪些主题有关”，时间线回答“它在什么阶段发生”。不要为了显得丰富而建立几十种维度；能让读者做出下一次点击的结构才有价值。", "",
      "| 结构 | 适合表达 | 维护建议 |", "| --- | --- | --- |", "| 分类 | 稳定的大主题 | 控制在少量顶级节点 |", "| 标签 | 跨分类的关联 | 定期合并近义词 |", "| 版本 | 内容的演进 | 保留修订原因 |", "",
      "## 一次可持续的整理", "",
      "- [x] 为每篇文章写独立摘要", "- [x] 检查旧链接是否仍然有效", "- [ ] 将重复标签合并", "- [ ] 给长期项目补上最新进展", "",
      "我会把“完成”理解为可继续使用，而非从此不再变化。摘要、版本历史和清楚的关联，都是给未来的自己留下的路标。",
    ].join("\n"),
  },
  {
    title: "从 LRC 时间轴到同步歌词播放器", slug: "lrc-synchronized-lyrics-player", category: "technology", tags: ["music", "typescript", "interaction"], cover: "/images/post-4.jpg", publishedAt: "2026-11-01T12:00:00.000Z",
    excerpt: "解析时间标签、寻找当前歌词并处理拖动进度，是实现同步播放体验的核心。",
    content: [
      "# 从 LRC 时间轴到同步歌词播放器", "",
      "一首带时间轴的歌词可以表示为有序时间点。播放器无需在每一帧扫描全文，只需在音频时间更新时找到最后一个不晚于当前时间的条目。", "",
      "```ts", "export function parseLrc(source: string) {", "  return source.split(/\\r?\\n/).flatMap((line) => {", "    const match = line.match(/^\\[(\\d+):(\\d+(?:\\.\\d+)?)\\](.*)$/);", "    if (!match) return [];", "    return [{ time: Number(match[1]) * 60 + Number(match[2]), text: match[3].trim() }];", "  }).sort((a, b) => a.time - b.time);", "}", "```", "",
      "若歌词时间为 $t_i$、播放位置为 $p$，当前索引 $k$ 满足 $t_k\\leq p<t_{k+1}$。寻找过程可使用二分搜索，把复杂度从 $O(n)$ 降为 $O(\\log n)$。", "",
      "## 用户操作永远优先", "",
      "用户主动滚动歌词时，应暂时停止自动跟随，在几秒无操作后再恢复；拖动音频进度后则立即重新定位。还要处理空行、一行多个时间标签和纯文本歌词，不能让格式瑕疵导致整首歌不可播放。", "",
      "- [x] 时间标签解析与排序", "- [x] 当前行高亮", "- [x] 手动滚动后延迟跟随", "- [ ] 为乱序与缺失时间标签增加测试", "",
      "同步只是基础。音量记忆、播放失败反馈和移动端后台策略，才共同构成真正可用的播放器。",
    ].join("\n"),
  },
  {
    title: "个人博客也需要认真设计备份与恢复", slug: "personal-blog-backup-recovery", category: "technology", tags: ["prisma", "operations"], cover: "/images/post-5.jpg", publishedAt: "2026-11-10T03:00:00.000Z",
    excerpt: "备份的价值不在文件生成的那一刻，而在需要恢复时它仍然完整、可读且经过演练。",
    content: [
      "# 个人博客也需要认真设计备份与恢复", "",
      "数据库快照只保存结构化记录，上传的图片、音频与视频仍在另一套存储里。完整方案必须同时描述二者，否则恢复出文章列表，却发现所有封面都失效。", "",
      "## 区分合并与覆盖", "",
      "合并模式按 ID 更新或插入记录，适合迁移部分数据；覆盖模式会清除目标表再恢复，必须要求显式确认，并在执行前自动保留当前快照。两者都应先检查格式、版本、表名和记录数量。", "",
      "```sh", "node scripts/backup.mjs", "node scripts/restore.mjs backup.json --validate", "node scripts/restore.mjs backup.json --apply --overwrite", "```", "",
      "恢复流程要遵循外键顺序：先用户与分类，再文章和标签关联，最后评论、日志等附属记录。带父级关系的留言可以先清除 `parentId` 导入，再统一补回关系。", "",
      "| 层级 | 内容 | 推荐方式 |", "| --- | --- | --- |", "| 数据库 | 文章、设置、用户 | 事务化 JSON 或数据库原生快照 |", "| 文件 | 图片、音视频 | 对象存储版本与异地副本 |", "| 配置 | 环境变量 | 密码管理器，不写进备份 |", "",
      "至少每季度做一次隔离环境恢复演练，并核对文章数量、媒体可访问性与管理员登录。没有验证过的备份，只是一份愿望。",
    ].join("\n"),
  },
  {
    title: "雨后林间摄影：把微光留在画面里", slug: "forest-photography-after-rain", category: "life", tags: ["photography", "writing"], cover: "/images/post-6.jpg", publishedAt: "2026-11-18T10:40:00.000Z",
    excerpt: "一次雨后散步，也是一场关于快门、色温和观察方式的练习。",
    content: [
      "# 雨后林间摄影：把微光留在画面里", "",
      "雨停后的森林没有强烈的明暗边界，叶片却多了一层柔和反光。我通常会收起急着寻找大片的心思，先观察脚边的水面、树皮和远处被雾气分开的树冠。", "",
      "## 让曝光服务于氛围", "",
      "为了避免叶片高光溢出，可以适当降低曝光补偿。若镜头焦距为 $f$ 毫米，手持拍摄的保守快门经验值常写作 $1/f$ 秒；但机身防抖、被摄物移动和个人稳定性都会改变这个起点，它并不是必须服从的公式。", "",
      "白平衡也不必绝对中性。略冷的背景能保留雨后空气感，而一盏暖色灯或一片黄叶足以成为视觉锚点。后期时先调整整体明暗，再处理局部颜色，避免把每片叶子都拉成同样鲜艳。", "",
      "- [x] 擦拭镜头并检查防水", "- [x] 用低速连拍保留清晰瞬间", "- [x] 同时记录远景与细节", "- [ ] 回家后当天完成备份与筛选", "",
      "最动人的照片往往不是参数最复杂的一张，而是它让你重新记起当时的声音：水滴从叶尖落下，鞋踩过湿润泥土，风穿过很高的树梢。摄影由此成为文字之外的另一本日记。",
    ].join("\n"),
  },
];

async function main() {
  const [adminHash, editorHash] = await Promise.all([bcrypt.hash(adminPassword, 12), bcrypt.hash(editorPassword, 12)]);
  const admin = await prisma.user.upsert({
    where: { username: process.env.ADMIN_USERNAME || "admin" },
    update: { email: (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase(), role: "admin", status: "active", deletedAt: null },
    create: { username: process.env.ADMIN_USERNAME || "admin", email: (process.env.ADMIN_EMAIL || "admin@example.com").toLowerCase(), passwordHash: adminHash, role: "admin", status: "active", avatar: "/images/poster.jpg" },
  });
  const editor = await prisma.user.upsert({
    where: { username: process.env.EDITOR_USERNAME || "editor" },
    update: { email: (process.env.EDITOR_EMAIL || "editor@example.com").toLowerCase(), role: "editor", status: "active", deletedAt: null },
    create: { username: process.env.EDITOR_USERNAME || "editor", email: (process.env.EDITOR_EMAIL || "editor@example.com").toLowerCase(), passwordHash: editorHash, role: "editor", status: "active" },
  });
  for (const category of categories) await prisma.category.upsert({ where: { slug: category.slug }, update: category, create: category });
  for (const tag of tags) await prisma.tag.upsert({ where: { slug: tag.slug }, update: tag, create: tag });
  const categoryRows = await prisma.category.findMany();
  const tagRows = await prisma.tag.findMany();
  for (const [index, entry] of posts.entries()) {
    const data = {
      title: entry.title, slug: entry.slug, excerpt: entry.excerpt, content: entry.content, cover: entry.cover,
      status: "published", publishedAt: new Date(entry.publishedAt), pinned: index === 0, readingTime: Math.max(3, Math.ceil(entry.content.length / 500)),
      seoTitle: entry.title, seoDescription: entry.excerpt, language: "zh-CN", categoryId: categoryRows.find((item) => item.slug === entry.category)?.id || null,
      authorId: index % 3 === 2 ? editor.id : admin.id, deletedAt: null,
    };
    const post = await prisma.post.upsert({ where: { slug: entry.slug }, update: data, create: data });
    await prisma.postTag.deleteMany({ where: { postId: post.id } });
    await prisma.postTag.createMany({ data: entry.tags.map((slug) => ({ postId: post.id, tagId: tagRows.find((item) => item.slug === slug)!.id })) });
    await prisma.postVersion.upsert({ where: { postId_version: { postId: post.id, version: 1 } }, update: { title: post.title, content: post.content, excerpt: post.excerpt }, create: { postId: post.id, title: post.title, content: post.content, excerpt: post.excerpt, version: 1 } });
  }
  for (const tag of tagRows) await prisma.tag.update({ where: { id: tag.id }, data: { count: await prisma.postTag.count({ where: { tagId: tag.id, post: { deletedAt: null } } }) } });

  const musicData = {
    name: "Ori · 森林回声", artist: "Ori", album: "星屿原声集", src: "/music/ori-forest-echo.mp3", cover: "/images/poster.jpg", sort: 1, enabled: true,
    lyrics: "[00:00.00] 星屿日志 · 森林回声\n[00:08.00] 风穿过沉睡的树影\n[00:16.00] 微光沿着叶脉旅行\n[00:24.00] 我把未说完的故事\n[00:32.00] 留给远方的回音\n[00:40.00] 当星光落进清澈眼睛\n[00:48.00] 森林也轻轻苏醒\n[00:56.00] 愿每一次孤独前行\n[01:04.00] 都有温柔与你呼应",
  };
  const existingMusic = await prisma.music.findFirst({ where: { name: musicData.name, artist: "Ori", deletedAt: null } });
  if (existingMusic) await prisma.music.update({ where: { id: existingMusic.id }, data: musicData });
  else await prisma.music.create({ data: musicData });

  for (const [key, value] of Object.entries(settings)) {
    const group = key.startsWith("seo") || key === "sitemapEnabled" ? "seo" : key.startsWith("maintenance") ? "system" : key.startsWith("player") || key === "musicEnabled" ? "player" : key.startsWith("social") || ["footerText", "copyright", "icp", "policeIcp"].includes(key) ? "social" : "general";
    await prisma.setting.upsert({ where: { key }, update: { value, group, isPublic: key !== "analyticsCode" }, create: { key, value, group, isPublic: key !== "analyticsCode", description: `站点配置 ${key}` } });
  }

  const friendLinks = [
    { name: "Ori 官方世界", url: "https://www.orithegame.com/", avatar: "/images/poster.jpg", description: "走进充满光影与勇气的森林。", category: "recommended", status: "approved", sort: 1 },
    { name: "MDN Web Docs", url: "https://developer.mozilla.org/zh-CN/", avatar: null, description: "开放 Web 技术的可靠参考。", category: "recommended", status: "approved", sort: 2 },
  ];
  for (const item of friendLinks) {
    const existing = await prisma.friendLink.findFirst({ where: { url: item.url } });
    if (existing) await prisma.friendLink.update({ where: { id: existing.id }, data: item });
    else await prisma.friendLink.create({ data: item });
  }

  const projectData = [
    { name: "星屿日志", slug: "ori-starlight-blog", description: "融合沉浸式森林背景、Markdown 创作、音乐歌词与完整内容管理能力的个人博客。", screenshot: "/images/post-1.jpg", techStack: JSON.stringify(["Next.js", "TypeScript", "Prisma", "Tailwind CSS"]), url: "/", repository: null, status: "active", sort: 1 },
    { name: "微光歌词工具", slug: "starlight-lrc-tool", description: "面向独立音乐人的 LRC 时间轴校对与同步预览工具。", screenshot: "/images/post-4.jpg", techStack: JSON.stringify(["Web Audio", "React"]), url: null, repository: null, status: "completed", sort: 2 },
  ];
  for (const item of projectData) await prisma.project.upsert({ where: { slug: item.slug }, update: item, create: item });

  const timeline = [
    { title: "星屿的第一束光", description: "确定以森林、星光与文字作为个人站点的视觉起点。", date: new Date("2026-01-12T00:00:00.000Z"), icon: "sparkles", color: "#8b5cf6", type: "milestone", sort: 1 },
    { title: "内容系统上线", description: "文章、标签、评论与版本历史开始协同工作。", date: new Date("2026-06-20T00:00:00.000Z"), icon: "file-text", color: "#38bdf8", type: "site", sort: 2 },
    { title: "森林回声加入曲库", description: "全局播放器拥有了第一首带同步时间轴的音乐。", date: new Date("2026-09-08T00:00:00.000Z"), icon: "music", color: "#34d399", type: "creation", sort: 3 },
  ];
  for (const item of timeline) {
    const existing = await prisma.timelineEvent.findFirst({ where: { title: item.title, date: item.date } });
    if (existing) await prisma.timelineEvent.update({ where: { id: existing.id }, data: item });
    else await prisma.timelineEvent.create({ data: item });
  }

  const albumData = { title: "雨后森林", slug: "forest-after-rain", description: "收集雨后叶片、薄雾与微光的摄影切片。", cover: "/images/post-6.jpg", sort: 1 };
  const album = await prisma.album.upsert({ where: { slug: albumData.slug }, update: albumData, create: albumData });
  const photos = [
    { url: "/images/post-2.jpg", thumbnail: "/images/post-2.jpg", title: "叶间微光", description: "柔和的侧光穿过雨后叶片。", sort: 1 },
    { url: "/images/post-6.jpg", thumbnail: "/images/post-6.jpg", title: "林间小径", description: "沿着湿润的小路向森林深处。", sort: 2 },
  ];
  for (const item of photos) {
    const data = { ...item, albumId: album.id };
    const existing = await prisma.photo.findFirst({ where: { albumId: album.id, url: item.url } });
    if (existing) await prisma.photo.update({ where: { id: existing.id }, data });
    else await prisma.photo.create({ data });
  }

  const library = [
    { kind: "book", title: "《设计中的设计》", cover: "/images/post-3.jpg", rating: 4.8, review: "从日常物品重新理解设计的克制与体察。", status: "completed", tags: JSON.stringify(["设计", "思考"]), sort: 1 },
    { kind: "anime", title: "《紫罗兰永恒花园》", cover: "/images/post-2.jpg", rating: 4.9, review: "以细腻演出讨论书信、理解与无法直说的情感。", status: "completed", tags: JSON.stringify(["动画", "治愈"]), sort: 2 },
    { kind: "game", title: "Ori and the Will of the Wisps", cover: "/images/poster.jpg", rating: 5, review: "流动平台跳跃、宏大配乐与温柔叙事彼此成就。", status: "completed", tags: JSON.stringify(["游戏", "森林", "音乐"]), sort: 3 },
  ];
  for (const item of library) {
    const existing = await prisma.libraryItem.findFirst({ where: { kind: item.kind, title: item.title } });
    if (existing) await prisma.libraryItem.update({ where: { id: existing.id }, data: item });
    else await prisma.libraryItem.create({ data: item });
  }

  const recommendations = [
    { title: "A List Apart", url: "https://alistapart.com/", reason: "长期关注 Web 内容、设计与人本身的文章。", category: "article", enabled: true, sort: 1 },
    { title: "Web.dev", url: "https://web.dev/", reason: "性能、可访问性与现代 Web 能力的实用指南。", category: "tool", enabled: true, sort: 2 },
    { title: "Every Frame a Painting", url: "https://www.youtube.com/@everyframeapainting", reason: "通过镜头分析学习视觉叙事与剪辑节奏。", category: "creator", enabled: true, sort: 3 },
  ];
  for (const item of recommendations) {
    const existing = await prisma.recommendation.findFirst({ where: { url: item.url } });
    if (existing) await prisma.recommendation.update({ where: { id: existing.id }, data: item });
    else await prisma.recommendation.create({ data: item });
  }
  console.log(`Seed complete: ${posts.length} posts, ${categories.length} categories, ${tags.length} tags; admin=${admin.username}, editor=${editor.username}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
