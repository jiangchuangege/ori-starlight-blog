// 管理端帮助中心、编辑器速查与公开写作页共用的手册数据。
// 只描述当前代码已实现的行为；API 能力、界面能力与未实现边界分别标明。

export type HelpItem = { title: string; body?: string; code?: string; render?: string };
export type HelpSection = { id: string; title: string; intro?: string; items: HelpItem[] };

export const writingGuide: HelpSection = {
  id: "writing-guide",
  title: "写作全流程与字段",
  intro: "入口：/admin/posts/new；已有文章在 /admin/posts 中编辑。带“建议”的内容不是强制校验。",
  items: [
    { title: "1. 新建与填写", body: "进入“文章管理 → 新建文章”。标题、正文必填；标题最长 120 字，正文 API 上限 2,000,000 字符。标题变化时，在手动改 Slug 前会同步生成 Slug。" },
    { title: "2. Slug 与自动 301", body: "Slug 最长 160 字符，服务端转小写并将非字母/数字片段转为连字符，支持中文等 Unicode 字符。保存时若 Slug 改变，会写入旧 Slug 重定向；仅目标已发布、已到发布时间、未下线、未删除且非 private 时，旧 /posts/旧slug 才经中间件 301 到新地址。查询不缓存，草稿/回收站/私密目标不跳转；可在 admin 的“Slug 重定向”查看或补充。" },
    { title: "3. 摘要", body: "编辑器摘要最多 300 字；API 接受最多 500 字。留空保存时从正文去掉代码块、HTML、图片和 Markdown 标记后生成，长度读取站点设置 autoExcerptLength（默认 240，服务端限制 80–600 字，0 表示使用默认值）并加省略号。手动摘要优先；自动摘要用于列表、分享和未填写时的 SEO 描述。" },
    { title: "4. 封面", body: "右侧可点选、拖拽上传或粘贴站内/HTTP(S) 图片 URL；上传默认单图最大 10MB，支持 JPG/PNG/WebP/GIF/AVIF（界面提示虽列举常见格式，最终以服务端白名单为准）。没有裁剪器，也没有独立 alt 输入；详情页 alt 使用文章标题。建议 16:9、主体居中，卡片与详情会 object-cover 裁剪。" },
    { title: "5. 分类、标签与语言", body: "分类可留空或单选已有分类，父子分类在“分类管理”维护；标签从已有项多选，可搜索，最多 30 个（API 限制），编辑器不能回车新建标签。语言可选 zh-CN、zh-TW、en、ja。" },
    { title: "6. SEO", body: "SEO 标题留空用文章标题，SEO 描述留空用摘要。编辑器分别建议/限制为 60/160 字（输入框最多 80/200，保存时按 60/160 校验）；底层 API 上限为 100/300。前台输出 canonical、Open Graph、Twitter 卡片以及 Article、BreadcrumbList JSON-LD；无封面时使用站点海报。" },
    { title: "7. 置顶与互动", body: "编辑器可直接设置置顶；admin 也可在文章列表置顶/取消。允许评论、允许点赞默认为 true，但当前编辑表单没有这两个开关，只能通过文章 API 的 allowComments、allowLikes 字段按篇修改。" },
    { title: "8. 编辑、预览与保存", body: "正文支持编辑/分栏/预览三种视图和全屏按钮，Esc 退出全屏。Ctrl/Cmd+S 或“保存文章”写入服务端；首次保存后跳转编辑地址。已发布文章可新标签打开前台，但当前没有临时签名预览链接。" },
    { title: "9. 发布与导出", body: "admin 可选择草稿、立即发布或定时发布；editor 直接选择发布/定时会被服务端 403 拒绝，应保存草稿或按审核流程提交。已有文章可点击“导出 MD”，导出 frontmatter 与正文并记录审计。" },
    { title: "10. 发布后的检查", body: "在真实前台检查标题、Slug、正文、图片、公式、表格、附件权限、移动端和暗色主题。编辑器分栏预览与前台渲染插件并不完全相同，不能只看分栏预览就发布。" },
  ],
};

export const editorToolbar: HelpSection = {
  id: "editor-toolbar",
  title: "编辑器工具栏与快捷键",
  intro: "以编辑器实际按钮为准；macOS 用 Cmd 替代 Ctrl。没有列出的快捷键不要依赖。",
  items: [
    { title: "文字与段落按钮", body: "提供加粗、斜体、删除线、二级标题、引用、无序列表、行内代码、链接、图片和两列表格。选中文字后插入包裹符；未选中时插入占位文本。" },
    { title: "插图与速查", body: "“插图”可一次选择多张图片并上传插入；“速查”打开本手册的 Markdown 示例，点击“插入”将示例放到光标处。" },
    { title: "视图按钮", body: "编辑、分栏、预览仅切换当前显示方式；分栏在宽屏左右排列，窄屏仍按布局显示，不支持滚动同步、手机视口模拟或独立暗色预览。" },
    { title: "全屏", body: "点击全屏图标进入/退出，Esc 退出。没有 F11 或 Ctrl/Cmd+J 自定义快捷键。" },
    { title: "Ctrl/Cmd+B / I / K", body: "分别插入加粗、斜体和链接；这些快捷键只在正文 textarea 中处理。" },
    { title: "Ctrl/Cmd+S", body: "在正文中阻止浏览器默认保存并执行文章校验与保存；不是自动保存开关。" },
    { title: "Tab", body: "在正文光标处插入两个空格；不会执行列表缩进状态机。" },
    { title: "未提供的快捷操作", body: "当前没有工具栏代码块、任务列表、公式按钮，也没有 Ctrl/Cmd+H、Ctrl/Cmd+P、Ctrl/Cmd+Shift+C 等绑定；可通过“速查”插入对应源码。" },
  ],
};

export const shortcuts = editorToolbar;

export const markdownCheatsheet: HelpSection = {
  id: "markdown-cheatsheet",
  title: "Markdown 语法与真实渲染",
  intro: "下方由前台同一 Markdown 组件实时渲染，使用 GFM、语法高亮和 KaTeX。编辑器分栏预览只启用 GFM/高亮，数学公式请到本页或前台核验。",
  items: [
    { title: "标题", code: "# 一级标题\n## 二级标题\n### 三级标题", render: "前台生成标题；目录只提取 H2/H3，并处理重复标题锚点。" },
    { title: "粗体、斜体、删除线", code: "**粗体**、*斜体*、~~删除线~~", render: "按对应行内样式显示。" },
    { title: "转义", code: "\\*这不是斜体\\*", render: "反斜线可阻止 Markdown 标记被解析。" },
    { title: "引用", code: "> 引用第一行\n> 引用第二行", render: "显示为带左边框的引用块。" },
    { title: "无序与有序列表", code: "- 项目 A\n- 项目 B\n\n1. 第一步\n2. 第二步", render: "分别显示项目符号与数字编号。" },
    { title: "任务列表", code: "- [x] 已完成\n- [ ] 待处理", render: "GFM 复选框用于展示，不是文章内可编辑任务。" },
    { title: "链接", code: "[站外链接](https://example.com)\n\n[文章归档](/archive)", render: "HTTP(S) 外链新窗口打开并带 noopener noreferrer；站内链接不强制新窗口。" },
    { title: "图片", code: "![星屿海报](/images/poster.jpg)", render: "前台懒加载，点击图片打开灯箱；alt 用于替代文本，请改成准确描述。" },
    { title: "行内代码", code: "运行 `npm run dev` 启动开发服务", render: "显示等宽行内代码。" },
    { title: "围栏代码块", code: "```ts\nconst greeting: string = \"你好\";\nconsole.log(greeting);\n```", render: "按语言高亮；前台代码块有复制按钮。当前没有行号渲染。" },
    { title: "表格", code: "| 语法 | 状态 |\n| --- | --- |\n| GFM | 支持 |\n| KaTeX | 前台支持 |", render: "显示表格，容器可横向滚动。" },
    { title: "分割线", code: "上文\n\n---\n\n下文", render: "显示水平分割线。" },
    { title: "脚注", code: "这里有一个脚注[^note]。\n\n[^note]: 这是脚注内容。", render: "由 GFM 生成脚注引用与定义。" },
    { title: "数学公式", code: "行内公式 $E=mc^2$。\n\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$", render: "本页与前台用 KaTeX 渲染；编辑器分栏预览未加载数学插件，会显示源码。" },
    { title: "Mermaid 代码块", code: "```mermaid\ngraph LR\n  A[开始] --> B[结束]\n```", render: "当前只按普通代码块显示，不生成 Mermaid 图形；mermaidEnabled 只是已保存的配置项。" },
    { title: "HTML 片段", code: "<kbd>Ctrl</kbd> + <kbd>S</kbd>", render: "当前未启用 rehype-raw，原始 HTML 不会作为可信 HTML 渲染；请改用 Markdown。" },
  ],
};

export const imageUpload: HelpSection = {
  id: "image-upload",
  title: "粘贴、拖拽与图片处理",
  items: [
    { title: "正文粘贴", body: "在正文 textarea 中 Ctrl/Cmd+V，剪贴板含图片时阻止默认粘贴并上传；纯文本仍按普通文本粘贴。上传成功后按 ![原文件名](URL) 插入光标处。" },
    { title: "拖拽与多图", body: "可将图片拖入正文，或用“插图”多选。编辑器按顺序上传，单张默认不能超过 10MB；混合文件只处理 MIME 为 image/* 的项。当前正文上传只有整体进行提示，没有逐图百分比和逐图重试按钮，失败后需重新选择/粘贴。" },
    { title: "格式与安全校验", body: "服务端校验 MIME、扩展名、大小和文件魔数，支持 JPG/JPEG、PNG、GIF、WebP、AVIF；SVG 禁止上传。默认上限可由 MAX_IMAGE_MB 改变，编辑器客户端仍按 10MB 预检，因此提高服务端上限也需同步调整客户端才真正可用。" },
    { title: "默认图像处理", body: "新上传的非 GIF 图片默认限制最大宽度 2400px（不放大）、转 WebP 质量 82，并在发生变化时保留原图。可在“写作与媒体”改为 AVIF（优先，质量 55）、关闭转换或关闭保留原图；处理失败回退原图。不会自动生成多尺寸缩略图。" },
    { title: "水印与 CDN", body: "可对新上传的非 GIF 图片配置文字水印；历史图片不批处理。mediaCdnDomain 配置后，本地 /api/files/ 请求可跳转 CDN，需自行保证 CDN 路径与缓存策略一致。" },
    { title: "alt 与插入后检查", body: "上传不会理解图片内容，alt 默认只是清理后的文件名。请手动改成描述性 alt，并检查 URL、裁切和灯箱。外链图片不会因粘贴 Markdown 而自动转存。" },
    { title: "媒体库批量上传", body: "/admin/media 支持点选或拖拽，每批最多 20 个，提供逐项进度与失败重试；可复制 URL、分组、重命名、检测引用、软删除与恢复。" },
  ],
};

export const autoSave: HelpSection = {
  id: "auto-save",
  title: "自动保存、本地草稿与离开提示",
  items: [
    { title: "浏览器本地草稿", body: "任意文章有未保存修改时，停止变化约 800ms 后写入 localStorage，键为 admin:post-draft:new 或 admin:post-draft:文章ID。它只存在当前浏览器，不是跨设备同步，也不等于服务端保存。" },
    { title: "新文章", body: "新文章只做本地自动草稿，不会每 30 秒自动创建服务端文章。第一次点击保存后才获得文章 ID。" },
    { title: "已有文章服务端自动保存", body: "仅当已有文章处于 draft、标题和正文均非空且有未保存修改时，停止变化约 5 秒后 PATCH 到服务端。autosave 不增加版本号、不生成新版本；发布后或定时状态不自动写服务端。" },
    { title: "状态显示", body: "底部显示未保存更改、本地保存时间、正在自动保存或最近保存时间。自动保存失败显示原因，可继续编辑并再次保存；没有“停止输入 2 秒”或“固定每 30 秒服务端保存”的规则。" },
    { title: "恢复与忽略", body: "新文章进入时会直接载入本地草稿；编辑已有文章时发现本地草稿，会显示“恢复草稿/忽略”，由你决定是否覆盖当前表单。成功手动保存或自动保存且期间无新修改时清除本地副本。" },
    { title: "离开提醒", body: "有未保存修改时，刷新/关闭会触发 beforeunload；点击站内非新窗口链接也会确认。浏览器可能统一提示文案，不能只依赖提醒保护内容。" },
    { title: "断网与会话过期", body: "本地草稿可在正常 localStorage 环境下保留，但代码没有离线队列和自动重放保证。恢复网络后请核对再手动保存；401 会引导重新登录。" },
  ],
};

export const versionHistory: HelpSection = {
  id: "version-history",
  title: "版本、差异与协作冲突",
  items: [
    { title: "版本生成", body: "新建文章生成 v1；通过更新接口进行非 autosave 保存会增加版本并保存标题、摘要、正文。服务端保留最近 100 个版本，界面也最多读取 100 个。定时调度与部分批量状态操作不走同一版本创建流程。" },
    { title: "版本历史与行级对比", body: "“版本历史”可展开任一版本，查看标题、时间、字数、摘要与原始 Markdown，并可恢复。点“对比当前”会按行对比该版本与当前编辑内容，绿色 + 为新增、红色 - 为删除，顶部显示增删行数；超过约 40 万行的超长内容会跳过逐行对比。没有字符级高亮、任意两版互相比对或命名版本。" },
    { title: "恢复", body: "恢复需二次确认，只恢复标题、摘要和正文，并生成一个新版本，当前内容仍留在历史中。不会恢复封面、分类、标签、SEO、权限或发布计划。" },
    { title: "乐观并发校验", body: "手动保存携带当前 version；若服务端版本已变化，返回 409“文章已被其他会话修改，请刷新后合并更改”。请先复制/导出当前修改，再刷新人工合并，系统不会自动三方合并。" },
    { title: "PostLock 编辑锁边界", body: "更新时服务端会拒绝其他用户尚未过期的 PostLock，并返回 409；但当前版本没有创建、续期或释放锁的管理界面/公开操作流程。因此不能把“完整编辑锁”当作已交付协作能力，实际主要依赖版本冲突校验。" },
  ],
};

export const writingStandards: HelpSection = {
  id: "writing-standards",
  title: "写作建议（非强制限制）",
  items: [
    { title: "结构", body: "页面主标题已是文章标题，正文建议从 H2 开始，按 H2/H3 分层，避免跳级；长文用目录可读的明确标题。" },
    { title: "摘要与 SEO", body: "摘要建议 80–160 字，SEO 标题建议不超过 60 字、描述不超过 160 字；真正输入/API 上限以“写作全流程与字段”为准。" },
    { title: "分类与标签", body: "分类不是必填，建议只选最贴切的一项；标签建议 3–8 个，最多 30 个，避免重复与过宽。" },
    { title: "图片与代码", body: "封面建议 16:9，正文图片写描述性 alt；代码块标语言。没有封面 2MB、尺寸 1200×675 或长边 2000px 的强制规则，上传和压缩限制以实际配置为准。" },
  ],
};

export const coverFlow: HelpSection = {
  id: "cover-flow",
  title: "封面选择流程",
  items: [
    { title: "上传或 URL", body: "点击/拖拽上传，或把站内路径、HTTP(S) 地址粘贴到封面字段。上传成功后仍需保存文章；更换封面不会自动删除旧媒体。" },
    { title: "没有媒体库选择器与裁剪", body: "当前封面面板不会打开媒体库，也不提供 16:9/4:3/1:1 裁剪。可从媒体库复制 URL 后粘贴；裁切请预先处理图片。" },
    { title: "展示", body: "编辑器预览按 16:9 显示；文章详情头图约 21:9，卡片按比例 object-cover。关键主体应居中，移动端要单独检查。" },
    { title: "alt 与加载", body: "前台详情封面 alt 自动采用“文章标题 封面”，没有独立封面 alt 字段；详情封面高优先级加载，列表图片按组件策略懒加载。" },
  ],
};

export const tagCategory: HelpSection = {
  id: "tag-category",
  title: "标签、分类与系列专题",
  items: [
    { title: "分类", body: "文章编辑器单选已有分类或“未分类”；/admin/categories 可维护名称、Slug、描述、排序和父子关系。" },
    { title: "标签", body: "编辑器只能搜索并勾选已有标签；/admin/tags 负责新建和维护。简单 MD 与外部平台导入则可按名称自动创建标签/分类，导入最多取前 30 个标签。" },
    { title: "系列管理", body: "admin 在 /admin/series 创建系列标题、Slug、简介、封面、SEO 与排序；前台 /series 和 /series/:slug 展示当前可见文章，按 seriesOrder、发布时间升序。" },
    { title: "文章加入系列的界面边界", body: "文章 API 支持 seriesId 与 seriesOrder，但当前 PostEditor 表单没有系列字段。因此创建系列是界面能力，把文章加入系列需通过受权限保护的文章 API，不能声称编辑器已有下拉选择。" },
    { title: "删除系列", body: "系列为软删除；仍有未删除文章引用时服务端返回 409，需先通过文章 API 迁移或取消关联。" },
  ],
};

export const seoGuide: HelpSection = {
  id: "seo-guide",
  title: "SEO、分享与可访问性",
  items: [
    { title: "文章元信息", body: "文章 SEO 标题/描述按文章字段回退，canonical 指向当前 Slug；标签成为 keywords，封面或默认海报用于 OG/Twitter。标题输出最长截取 100，描述最长 300，编辑器仍建议 60/160。" },
    { title: "结构化数据", body: "文章页生成 Article 与 BreadcrumbList JSON-LD，包含作者、语言、发布时间、修改时间与正文长度；锁定文章不输出正文 wordCount。" },
    { title: "可见性与索引", body: "非 public 文章元信息设置 noindex,follow；private 不对普通读者展示。RSS/Atom 和动态文章 sitemap 只应收录符合公开条件的内容，另以实际 SEO 查询规则验收。" },
    { title: "全站设置", body: "admin 在“站点设置 → SEO”配置全站默认标题、描述、关键词、robots 和 sitemap 开关。NEXT_PUBLIC_SITE_URL/站点 URL 影响 canonical、OG、RSS 与二维码绝对地址，生产必须使用真实 HTTPS 地址。" },
    { title: "图片与文字可访问性", body: "正文图片必须有有意义的 alt，链接文字说明目的；背景视频 aria-hidden、始终静音，系统 prefers-reduced-motion 时默认降级海报。WCAG AA 是验收目标，不是自动认证。" },
  ],
};

export const draftPublish: HelpSection = {
  id: "draft-publish",
  title: "状态、定时发布与回收站",
  items: [
    { title: "draft / pending", body: "draft 为草稿；pending 为待审核，二者前台不可见。当前编辑表单只列出 draft/published/scheduled，pending 需审核 API 流程提交。" },
    { title: "published", body: "发布需 published 状态、publishedAt 已到且未删除、未到 unpublishAt。admin 在编辑器发布或文章列表批量发布；editor 无发布权限。" },
    { title: "scheduled", body: "admin 选择未来本地日期时间，浏览器转 ISO 后保存；服务端再次校验必须晚于当前。没有独立站点时区选择器，按运行环境/输入转换解释。" },
    { title: "调度如何触发", body: "调度器在公开文章查询、文章 API 和系列页等请求到来时运行，同一进程最短间隔 15 秒，每类最多取 100 条，使用条件 updateMany 防重复并写通知/审计。它不是独立 cron 保证；完全无请求时不会主动准点执行。" },
    { title: "定时下线", body: "API 的 unpublishAt 到期后转为 withdrawn 并通知作者；当前编辑表单没有定时下线字段，只能经文章 API 设置。恢复回收站会同时清空 scheduledAt 与 unpublishAt。" },
    { title: "withdrawn（撤回）", body: "admin 在文章列表“撤回”后状态为 withdrawn，不是 draft；前台不可见，可再由 admin 发布。单篇保存状态 also 受权限校验。" },
    { title: "回收站与恢复", body: "删除先软删除并标记 withdrawn；editor 只能操作自己的未发布文章，admin 可管理全部。文章恢复回到 draft，清审核状态与 scheduledAt/unpublishAt。admin 还可在 /admin/recycle 统一管理文章、评论、媒体、音乐和用户；30 天仅为到期提醒，不会自动物理删除。" },
    { title: "彻底删除确认", body: "仅 admin 可彻底删除。/admin/recycle 要求输入“彻底删除”，文章管理自己的回收站视图仍要求输入完整文章标题；两种入口都不可撤销并写审计，执行前先导出/备份。" },
  ],
};

export const articleStatus = draftPublish;
export const scheduledPublish: HelpSection = { ...draftPublish, id: "scheduled-publish", title: "定时发布与下线" };
export const withdraw: HelpSection = { ...draftPublish, id: "withdraw", title: "撤回与回收站" };

export const recycleBin: HelpSection = {
  id: "recycle-bin",
  title: "统一回收站（admin）",
  intro: "入口：/admin/recycle。文章、评论、媒体、音乐、用户统一搜索、分页、恢复与彻底删除。",
  items: [
    { title: "范围与列表", body: "页面与 /api/v1/recycle 均仅 admin 可用。五个类型页签显示各自数量，可按当前类型的标题、Slug、内容、文件名、艺术家或账号等字段搜索；每页 20 条，显示原状态、删除时间和保留截止。" },
    { title: "恢复到安全状态", body: "文章恢复为 draft，reviewStatus 同步为 draft，并清 scheduledAt/unpublishAt；评论恢复为 pending 待审核；媒体撤销软删除；音乐恢复后 enabled=false；用户恢复后 status=disabled。音乐和用户都需之后人工启用，不能恢复原公开/可用状态。" },
    { title: "恢复冲突", body: "文章 Slug 已被未删除文章占用、用户用户名或邮箱已被启用中的其他账号占用时返回 409，需先处理冲突再恢复。批量结果逐项显示，某一项冲突不会撤销其他成功项。" },
    { title: "30 天是提醒，不是自动删除", body: "保留截止按 deletedAt + 30 天计算，只用于提醒管理员定期清理。到期后记录仍保留，系统没有 TTL 定时物理删除，也不会在列表请求中隐式清除；可继续恢复，或由 admin 主动彻底删除。/admin/danger 的“清空全部回收站”也可在输入 DANGER 后集中清理。" },
    { title: "单个与批量操作", body: "支持单项恢复/彻底删除、勾选当前页及批量恢复/彻底删除；API 每次最多 50 个 ID。操作逐项执行并分别写 recycle.restore 或 recycle.permanent 审计，部分失败时成功项不回滚，失败原因和是否可重试会列出。" },
    { title: "彻底删除与关联影响", body: "统一回收站必须准确输入“彻底删除”才能继续，操作不可撤销且不会先自动备份。文章会删除版本、附件和互动等关联；评论的子评论保留并转为顶级；媒体删除记录并尝试删除对应存储文件；音乐记录不会连带删除独立媒体文件。" },
    { title: "用户删除保护", body: "不能彻底删除当前登录账号。目标用户仍关联任意文章或媒体时返回 409，必须先转移归属，避免破坏内容完整性。软删除、恢复停用与彻底删除是三个不同状态/动作。" },
  ],
};

export const readingAccess: HelpSection = {
  id: "reading-access",
  title: "阅读权限、版权与附件",
  intro: "visibility、版权等字段已接入文章 API 和前台，但当前基本编辑表单未全部暴露。",
  items: [
    { title: "public（默认）", body: "满足发布状态和时间条件即可阅读；正文、附件、评论和分享按各自开关/权限显示。" },
    { title: "private", body: "普通访客和普通用户得到 404，不进入公开列表；不要只依赖隐藏链接。管理人员通过管理接口处理。" },
    { title: "login", body: "需要有效 active 登录会话，未登录提示登录；注册默认关闭且可要求 admin 审核。登录并不赋予管理端权限。" },
    { title: "password", body: "列表可展示非正文信息，正文和附件需密码解锁。密码 bcrypt 哈希保存，解锁 Cookie 为 HttpOnly、2 小时有效；同一 IP+文章 15 分钟最多尝试 8 次。当前编辑表单没有 visibility/accessPassword 输入，需文章 API 设置。" },
    { title: "原创、转载与授权", body: "API 支持 copyright=original/reprinted/authorized，许可支持保留所有权利、CC BY、CC BY-SA、CC BY-NC、CC BY-NC-SA、CC0，以及 sourceUrl。前台页脚展示作者、许可链接与原文链接；默认 original + all-rights-reserved。当前表单未提供这些字段。" },
    { title: "撤回与缓存", body: "文章列表/正文 API、Slug 重定向、RSS 和分页 Sitemap 不使用公开缓存，避免撤回、下线或改为私密后继续返回旧内容；无需登录的公开媒体仍可使用长期 immutable 缓存。" },
    { title: "附件 API 与直链", body: "POST/GET /api/v1/posts/:id/attachments 可上传/列出；支持 PDF、ZIP、DOCX、TXT、MD/Markdown、CSV、SRT、VTT，每篇最多 20 个，附件默认最大 20MB（MAX_ATTACHMENT_MB 可改）。下载继承文章公开/登录/密码状态并计数；本地 /api/files 附件直链执行相同校验并禁用公开缓存，S3 当前 bucket 的附件由下载接口签发 120 秒签名 URL，受保护内容应使用私有桶。" },
    { title: "附件界面边界与删除", body: "当前 PostEditor 没有挂载附件管理组件，因此不能声称编辑页已有“上传附件”按钮。DELETE /api/v1/attachments/:id 可删除；正文仍引用时返回 409，显式 force=true 才会强制删除并软删除对应媒体记录。" },
  ],
};

export const reviewManagement: HelpSection = {
  id: "review-management",
  title: "多作者与审核",
  items: [
    { title: "作者与归属", body: "文章创建时 authorId 取当前登录用户；前台作者页 /authors/:id 展示公开文章。editor 的文章列表只显示自己的文章，编辑、删除、上传附件等操作有作者归属校验。" },
    { title: "提交审核", body: "文章 API 支持 status=pending、reviewStatus=pending，提交后记录 submittedAt。当前基本编辑表单没有“提交审核”按钮或 pending 选项，所以该步需要受权限保护的 API 调用。" },
    { title: "admin 审核", body: "/admin/review 仅 admin 可见，读取 pending 文章，可检查全文、填写最多 2000 字意见，选择“通过并发布”或“驳回修改”。通过会发布并写 reviewedAt/审核人；驳回回 draft。" },
    { title: "权限边界", body: "editor 不能直接发布或定时，也不能覆盖其他作者文章；admin 可审核、发布、撤回、置顶和管理系列。界面隐藏按钮不是权限边界，服务端仍会校验。" },
  ],
};

export const mediaAndGallery: HelpSection = {
  id: "media-gallery",
  title: "媒体库、图库与文章图片",
  items: [
    { title: "媒体库", body: "/admin/media 管理图片、音视频与附件，支持筛选、排序、分组、复制链接、预览和批量软删除。删除前检测文章、音乐、设置、照片等引用；强制删除仍是软删除，物理文件保留。" },
    { title: "公开相册", body: "admin/editor 可在 /admin/albums 创建相册，在 /admin/photos 上传照片、缩略图并关联相册；/gallery?album=slug 支持筛选，灯箱可用 Esc 关闭、左右键切换。" },
    { title: "文章图库边界", body: "PostGallery 模型已接通：正文用 ```gallery 代码块插入图库，前台按响应式网格渲染并支持灯箱（Esc/左右键），增删改排序走 /api/v1/posts/[id]/galleries。但编辑器还没有图库管理面板（创建/编辑/排序/插入标记），目前只能通过 API 或手写 ```gallery 标记维护，不能把它说成完整的可视化图库后台。" },
    { title: "音视频语法边界", body: "Markdown 没有自定义音频/视频嵌入语法；媒体库可托管并预览音视频，正文不要编造 ![](...) 之外的播放器扩展。" },
  ],
};

export const frontendTypo: HelpSection = {
  id: "frontend-reading",
  title: "前台阅读、分享与二维码",
  items: [
    { title: "阅读工具", body: "文章页提供 H2/H3 目录、阅读进度、14–21px 字号调整、亮暗主题、回顶、代码复制和图片灯箱，以及上一篇/下一篇、相关推荐。" },
    { title: "点赞、收藏与浏览", body: "点赞可按篇关闭，浏览器指纹与本地状态用于防重复/取消；浏览量在同一会话对同一文章只发起一次记录。登录用户可在文章底部“收藏这篇文章”，并在“我的星图（/me）”查看收藏；阅读足迹在登录状态下访问文章时自动写入阅读历史。" },
    { title: "分享渠道", body: "支持复制链接、系统分享（不支持时复制）、Twitter、微博、QQ 空间；分享事件按渠道异步记录。没有把微博/Twitter 等说成可配置关闭项。" },
    { title: "文章分享二维码", body: "“微信 / 二维码”生成当前文章 SVG 二维码，可扫码或下载；地址优先取站点 siteUrl 的 origin，否则取当前请求 origin。二维码接口同样校验文章可读性。" },
    { title: "支付二维码不是分享二维码", body: "站点赞助码在“站点设置 → 前台内容”配置，和文章自动生成的分享二维码是两种功能，详见“前台与站点配置”。" },
  ],
};

export const accountFeatures: HelpSection = {
  id: "account-calendar",
  title: "收藏、阅读历史与归档",
  items: [
    { title: "收藏与阅读历史", body: "登录用户可在文章底部点击“收藏这篇文章”，再次点击取消；收藏与阅读历史都在“我的星图（/me）”分页签查看。“我的星图”只展示当前仍可读的文章（公开、密码、登录可见且未下线），私密/草稿/回收站文章不会出现。阅读历史在登录状态下访问文章时自动记录，同一篇只保留最近一次时间，可按条删除或一键清空；收藏/历史接口都需要登录，匿名访问返回 401。未登录点击收藏会提示先登录。ori-search-history 仍是本机搜索关键词记录，与账号收藏无关。" },
    { title: "归档不是发布日历", body: "/archive 按年/月/日展示当前可见已发布文章，支持年份折叠跳转。另有只读写作日历 /calendar，按月网格展示每天发文数量与文章链接、支持月份切换与回到本月；它不是可拖动排期的内容日历，也没有日历排期编辑器。" },
    { title: "计划管理入口", body: "当前排期通过文章 scheduledAt/unpublishAt 字段与文章列表状态筛选管理；/admin/tasks 可查看调度任务结果。定时下线字段仍需 API 设置。" },
  ],
};

export const realtimePreview: HelpSection = {
  id: "realtime-preview",
  title: "预览与真实前台差异",
  items: [
    { title: "编辑器分栏", body: "使用 ReactMarkdown + GFM + highlight，图片懒加载，链接新窗口；没有滚动同步、移动视口切换或暗色模式独立开关。" },
    { title: "帮助中心实时示例", body: "本页“Markdown 语法与真实渲染”直接调用前台 Markdown 组件，因此 GFM、KaTeX、代码复制、图片灯箱与 Mermaid 的代码块降级都以实际输出展示。" },
    { title: "前台额外能力", body: "前台比编辑器分栏多 remarkMath/rehypeKatex、H2/H3 锚点、代码复制和图片灯箱。公式、目录、灯箱最终应在前台已发布页面验收。" },
    { title: "HTML 与图表", body: "两处都未启用原始 HTML，也没有 Mermaid 渲染器；设置页出现配置键不等于渲染功能已接入。" },
  ],
};

export const wordCount: HelpSection = {
  id: "word-count",
  title: "字数与阅读时长口径",
  items: [
    { title: "编辑器状态栏", body: "去掉围栏代码、图片和 Markdown 符号后，中文字符与英文/数字词合计为字数，预计分钟 = ceil(字数/400)，至少 1 分钟；数学源码没有单独剔除规则。" },
    { title: "保存到前台", body: "编辑器保存会把上述分钟数写入 readingTime，前台文章和卡片显示该值。" },
    { title: "导入/API 默认", body: "未传 readingTime 时，服务端去掉代码块和 HTML 后按 CJK 350 字/分钟 + 其他词 220 词/分钟估算，至少 1 分钟。因此编辑器保存与导入文章可能略有差异，并非统一 300/200 口径。" },
  ],
};

export const responsive: HelpSection = {
  id: "responsive",
  title: "响应式与移动端",
  items: [
    { title: "编辑器", body: "字段和侧栏随断点重排，工具栏可横向滚动，正文最小高度 620px；分栏只在 lg 以上形成双列。没有单独手机预览模拟器。" },
    { title: "文章管理", body: "桌面表格在 md 以下切换为卡片操作，筛选与批量按钮换行；彻底删除等危险操作仍保留确认。" },
    { title: "前台阅读", body: "目录、文章栅格与导航按屏宽调整，表格/代码可横向滚动，阅读控件在移动端移到右下，需检查是否遮挡播放器与正文。" },
  ],
};

export const mdImport: HelpSection = {
  id: "md-import",
  title: "Markdown 文件导入",
  intro: "入口：/admin/posts → 导入 MD。此入口与“外部平台导入”是两套流程。",
  items: [
    { title: "文件与限制", body: "支持 .md/.markdown 点选多文件或拖拽，单次最多 20 个、单个不超过 2MB、本批文件总计不超过 20MB；同名同大小同修改时间会合并，超出 20 个的客户端列表会截断。服务端再次校验数量、扩展名、单文件和总大小。" },
    { title: "frontmatter 格式", body: "仅支持文件开头 --- 包裹的轻量 YAML 子集：标量、行内数组 [a,b]、块级 - 列表、true/false 与整数；不是完整 YAML。没有 frontmatter 时 data 为空。BOM 会去除，正文换行统一为 LF。" },
    { title: "字段", body: "支持 title、slug、date、tags、categories、cover、excerpt、seoTitle、seoDescription、pinned、draft。title 可省略：省略时依次回退到正文开头的第一个 # 一级标题（该标题行会从正文中移除，避免与文章标题重复渲染），再回退到文件名（去掉 .md 扩展名）。tags/categories 可数组或逗号字符串；只使用第一个分类。slug 不规范会警告并转换，tags 超过 30 截取。" },
    { title: "校验规则", body: "正文为空、date 非法、tags/categories 类型不符、摘要超过 500、cover 不是站内绝对路径或 HTTP(S) URL、扩展名错误都会使该文件失败。标题 120 字、Slug 160、SEO 100/300、正文 2,000,000 字符等限制也在预览中校验；正文相对图片路径和缺少 alt 会警告。" },
    { title: "date、发布与定时", body: "date 校验通过后会写入 publishedAt；定时时间来自界面的 scheduledAt，而不是 date。admin 可选草稿、直接发布或定时发布，定时必须晚于当前且不能与立即发布同时选择。draft:true 优先级最高，会强制草稿；editor 界面和服务端都只允许导入草稿。" },
    { title: "分类标签与封面", body: "标签和第一个分类不存在会按名称自动创建并警告；追加标签输入的是名称（虽然请求字段名为 appendTagIds），不是现有标签 ID。目标分类下拉优先于 frontmatter。封面 URL 只保存引用，不下载。" },
    { title: "正文图片", body: "相对路径和外链图片都仅作为 Markdown 文本保留，不自动上传/转存；没有“本地图片自动识别并补 alt”流程。导入后应逐一检查并替换失效地址。" },
    { title: "冲突策略与覆盖权限", body: "按未删除文章的 slug 或 title 查冲突：skip 默认跳过；rename 生成 -2、-3…新 slug；overwrite 更新匹配文章并保留历史版本。标题与 Slug 分别命中不同文章时拒绝不安全覆盖；editor 只能覆盖自己的文章，admin 可覆盖有权限管理的文章。覆盖会改正文、分类、标签与状态，先备份。" },
    { title: "第一步：真实解析预览", body: "点击“解析并预览”以 dryRun=true 校验全部文件，显示 created/overwritten/skipped/failed、标题、Slug、状态、摘要、正文片段、冲突、错误和警告，不创建文章、分类或标签。预览有失败项时不能确认导入；更换文件、状态、定时、冲突策略、分类或追加标签后必须重新预览。" },
    { title: "第二步：全批次事务导入", body: "预览全部可执行后才能确认。正式请求 atomic=true，在同一事务处理本批新建、覆盖、版本、重定向以及自动创建的分类/标签；任一文件失败或事务异常，所有写入全部回滚，不再保留“部分成功”。成功时才提交并返回导入结果，失败结果会标明同批次回滚。" },
    { title: "模板", body: "点击“下载 frontmatter 模板”访问 GET /api/v1/posts/import/template，获得与解析器匹配的示例。只有简单 MD 模板，没有 WordPress/Ghost 模板下载。" },
  ],
};

export const mdImportErrors: HelpSection = {
  id: "md-import-errors",
  title: "导入错误与重试",
  items: [
    { title: "整批请求被拒绝", body: "无文件、超过 20 个/单文件 2MB/总量 20MB、扩展名错误、外部文件为空、JSON/参数非法会在写入前返回 400/413；先修正文件与选项。" },
    { title: "MD 预览失败", body: "正文缺失、date 或定时时间非法、摘要/SEO 过长、cover/标签类型错误、权限不足等显示在对应文件行。dryRun 不写数据；存在失败项时确认按钮不可用，修正文件或选项后重新预览。" },
    { title: "MD 正式导入回滚", body: "确认后任何文件在二次校验、数据库写入或权限检查中失败，本批新建、覆盖、历史版本、重定向、自动创建标签/分类全部回滚。结果可能把预览时可执行的行标为“同批次存在失败项，事务已回滚”，这不表示该行已部分写入。" },
    { title: "外部格式错误", body: "WordPress 非 rss/channel、DOCTYPE/ENTITY、非法 XML 字符/实体/嵌套，Ghost 无 posts 数组或 JSON 错误，扩展名与手选来源不符，都会明确拒绝。单次最多 500 篇。外部平台每次确认的选区与 MD 一样使用全批次事务。" },
    { title: "重试与覆盖", body: "MD 预览失败需修正后重新预览，正式失败可依据回滚结果重试，重试批次仍是全量事务。外部导入也可只重试失败 key，重试是新的独立事务；overwrite 前始终核对目标，editor 不能覆盖他人文章。" },
  ],
};

export const externalImport: HelpSection = {
  id: "external-import",
  title: "WordPress / Hexo / Ghost 导入",
  intro: "入口：/admin/posts → 外部平台导入；支持 dryRun 预览和勾选条目后写入。",
  items: [
    { title: "文件与上限", body: "支持 .xml/.wxr、.md/.markdown、.json，最多 10 个、单个 10MB、总计 20MB，单次总计最多 500 篇文章。可自动识别或手动选 WordPress、Hexo、Ghost。" },
    { title: "WordPress WXR", body: "读取 rss/channel/item 中 post_type=post，跳过页面、附件、菜单和修订；解析标题、Slug、日期、状态、标签、首个分类、置顶、来源链接，并把 HTML 转 Markdown。限制 DOCTYPE/ENTITY、节点数和嵌套以防恶意 XML。" },
    { title: "Hexo", body: "一个 Markdown 文件对应一篇，读取 frontmatter，cover 可取 cover/thumbnail/photos[0]，摘要可取 excerpt/description；draft:true 或 published:false 为草稿，否则来源状态为发布。默认界面仍选择“全部存为草稿”。" },
    { title: "Ghost JSON", body: "查找 db[].data.posts 或 posts，读取 HTML/Mobiledoc/Lexical/plaintext、标签关联、featured、feature_image、状态与可见性；跳过非 post 页面。Lexical 转换较基础，复杂卡片需导入后人工修正。" },
    { title: "字段映射", body: "可配置标题来源、Slug 来源、正文 auto/html/mobiledoc/lexical/plaintext、摘要来源/自动生成、发布状态、发布日期、标签、分类和封面。默认全部草稿、保留来源日期和标签分类封面。" },
    { title: "状态与可见性保护", body: "选择“保留来源状态”时，非公开来源的已发布内容会改为草稿；无效/已过期的来源定时也改草稿并警告。editor 不能借导入直接发布/定时或覆盖他人文章。" },
    { title: "dryRun 预览", body: "预览只校验和查询，不创建文章、分类或标签；显示将新增/覆盖/跳过及逐条错误，可全选或勾选。修改文件、来源、映射或冲突策略后应重新预览。" },
    { title: "写入、冲突与事务", body: "确认后的勾选条目在同一事务写入，skip/rename/overwrite 与 MD 相同，覆盖走版本更新。atomic=true，任一条目失败则本次全部回滚；可只重试失败 key，重试是新的独立事务。预览和正式导入均写审计。" },
  ],
};

export const backgroundGuide: HelpSection = {
  id: "background-guide",
  title: "背景视频、裁剪与降级",
  intro: "入口：/admin/settings → 外观背景。上传/恢复默认后还必须点击“保存全部设置”。",
  items: [
    { title: "默认资源与开关", body: "默认 /videos/bg.mp4、/images/poster.jpg、/images/poster-mobile.jpg；backgroundEnabled=true、移动端播放=false、尊重减少动画=true、preload=none、遮罩=0.74。可填 URL 或上传替换，也可恢复默认三项。" },
    { title: "上传真实限制", body: "设置页仅接受 MIME 与扩展名匹配的 MP4/WebM，最大 200MB；浏览器读取元数据最多等 10 秒，时长须 >0 且 ≤180 秒，分辨率需有效且宽 ≤4096、高 ≤2160。服务端另做魔数/大小校验。建议 H.264 MP4、1920×1080、24–30fps、8–30 秒、无音轨、尽量 15MB 内；建议值不是硬限制。当前内置 MP4 为 720×1280、30fps、约 11.97 秒、1.55MiB，已无损移除静音 AAC 音轨并保留 faststart，完整解码校验通过。" },
    { title: "全屏与各屏裁剪", body: "视频和海报 fixed inset-0、100% 宽高、object-fit: cover 全屏铺满，object-position 居中（center center），不拉伸；窗口比例与素材比例不同时会从上下或左右裁掉边缘，扁宽窗口下上下裁剪较多。" },
    { title: "海报", body: "海报始终作为底层，加载前、失败和降级时可见。手机、减少动画或用户关闭时使用移动海报；其他桌面降级使用桌面海报。建议移动海报 1080×1920，桌面海报建议接近 16:9 并让主体居中，以减少裁切影响。" },
    { title: "移动端", body: "宽度 ≤768px 且 backgroundMobileEnabled=false 时不创建视频。即使允许移动播放，省流、2g、低电量或减少动画仍会覆盖为海报；移动海报不是单独移动视频源。" },
    { title: "弱网、省流与省电", body: "navigator.connection.saveData 或 effectiveType 为 2g/slow-2g 时仅海报；支持 Battery API 时，未充电且电量 ≤20% 仅海报。浏览器不支持这些 API 时无法凭空检测系统省电模式。" },
    { title: "减少动画与用户偏好", body: "prefers-reduced-motion 且“尊重减少动画”开启时不加载视频，CSS 也将动画/平滑滚动降为近零。桌面控制条可暂停/播放，也可永久关闭背景，偏好写 localStorage ori-bg-video。" },
    { title: "首屏与后台", body: "配置加载完成后，通过 requestIdleCallback（无则 300ms）延迟创建并播放，使用 muted/autoplay/loop/playsInline/disablePictureInPicture。preload 可选 none/metadata/auto，默认 none；实际下载量由浏览器决定。标签页隐藏暂停，回到前台按状态恢复。" },
    { title: "失败与自动播放受阻", body: "视频 error 时保留海报，桌面显示“重试背景”；自动播放被拒绝显示“点击播放背景”。失败不阻塞正文和音乐。移动/降级状态没有桌面控制条。" },
    { title: "性能与可读性", body: "背景性能已移除大面积毛玻璃/backdrop-filter 重绘，视频层使用静态渐变遮罩；保留空闲时懒加载、后台暂停和移动端海报降级，遮罩强度 0–1 可调。不要用视觉描述替代实测，应检查首屏 LCP、流量、后台 CPU/GPU、文字对比和播放器共存。" },
    { title: "SEO 与可访问性", body: "装饰视频 aria-hidden、无自动声音、海报 alt 为空，主要 SEO 由页面元信息而非视频承担。正文和导航必须在海报/视频两种状态都清晰可读，减少动画不能只隐藏控件却仍播放。" },
  ],
};

export const siteConfiguration: HelpSection = {
  id: "site-configuration",
  title: "前台与站点配置",
  items: [
    { title: "设置入口与保存", body: "/admin/settings 分站点信息、外观背景、前台内容、社交页脚、播放器、功能开关、SEO、维护模式、写作与媒体、评论策略、注册与集成。服务端 settings 读写仅 admin；保存后清公开设置缓存。" },
    { title: "站点与页脚", body: "可配置名称、URL、描述、Logo、首页文案、主题色、社交链接、RSS、页脚、版权与备案。分析脚本、OAuth 密钥等不是公开设置，必须只使用可信来源并妥善保管。" },
    { title: "公告、帮助与公开写作页", body: "可开关公告、管理端帮助入口和公开“如何写博客”入口。开关控制展示入口不等于所有路由都增加权限；帮助文档以当前代码行为为准。" },
    { title: "支付/赞助二维码", body: "“前台内容”可启用支付二维码、上传/填写 paymentQrImage 和最多 40 字说明。当前已核实通用二维码在 /support 展示；文章页没有渲染此赞助码，设置页“文章页展示”的提示不能当已实现能力。支付由外部平台完成，本站不处理支付流水。" },
    { title: "微信/支付宝独立二维码", body: "公开支持页还读取 supportWechatQr/supportAlipayQr，但当前设置表单只暴露通用 paymentQrImage；若通过 API 配置独立键，需自行上传素材并验收，不要寻找不存在的三个上传框。" },
    { title: "评论与功能开关", body: "可配置文章评论、留言、搜索、点赞、订阅、音乐及评论审核等。接口与前台均需按对应功能验收；不要把所有策略字段都理解为每个 API 路径已经完整使用。" },
    { title: "维护模式", body: "开启需二次确认，保存后公开访客看到维护页；维护提示与搜索引擎抓取选项可配置。操作前保存内容并验证管理员仍能进入后台。" },
    { title: "外部集成边界", body: "注册开关和审核已接入；OAuth 客户端配置及 Webhook 等配置可保存，但当前仓库没有完整 OAuth 回调路由交付。保存 Client ID/Secret 不代表第三方登录已连通，未实测不得宣称上线。" },
    { title: "写作设置的边界", body: "webp/avif、保留原图、最大宽度、水印和 CDN 会进入实际上传流程；autoExcerptLength 已接入新建/更新文章与 MD 导入的自动摘要（80–600 字）。Mermaid、PlantUML、代码行号/主题等虽有设置项，但 Markdown 尚未接入 Mermaid/行号/主题切换；PlantUML 仅预留标识。" },
  ],
};

export const comments: HelpSection = {
  id: "comments",
  title: "评论与留言",
  items: [
    { title: "评论审核", body: "全局 commentsEnabled 关闭时评论 API 拒绝；commentApproval 控制先审后发。文章 allowComments 关闭时前台不显示评论区，可通过文章 API 按篇设置。后台 /admin/comments 处理审核、回复关系与批量操作。" },
    { title: "提交限制", body: "昵称最多 40、正文 2–2000 字，邮箱必填且合法；当前评论接口按 IP 10 分钟 5 次，10 分钟内相同邮箱+内容防重复。公开响应不返回邮箱、IP、UA。" },
    { title: "策略配置需按路由验收", body: "设置页另提供游客/登录、验证码、频率、敏感规则、白黑名单和通知等入口；具体是否被当前评论路由完整执行必须测试，不能仅凭配置字段宣称全部生效。" },
    { title: "留言与友链", body: "留言和友链申请分别走公开资源入口，公开提交默认 pending；后台审核后公开。公开留言只返回必要字段，联系邮箱不公开展示。" },
  ],
};

export const permissions: HelpSection = {
  id: "permissions",
  title: "权限矩阵",
  intro: "admin 继承 editor 内容权限；普通用户与游客不能进入管理端。最终以服务端校验为准。",
  items: [
    { title: "游客 / user", body: "管理页：游客跳登录，user 回前台；管理 API 通常 401/403。公开阅读按 visibility 和发布时间控制，user 可阅读 login 内容但不能写文章、配置站点或查看审计。" },
    { title: "editor：自己的内容", body: "可新建、编辑、保存草稿、版本、导出、MD/外部导入、媒体/音乐/标签分类/评论/相册等日常内容；文章列表仅自己的文章，编辑/删除/附件等校验作者。不能直接发布、定时、撤回、置顶或删除已发布文章。" },
    { title: "editor：审核与系列", body: "可通过 API 提交 pending，但没有 /admin/review 权限；不能管理系列、Slug 重定向、订阅者、通知、举报和任务，这些资源仅 admin。" },
    { title: "admin", body: "可管理全部文章、审核、发布/定时/撤回/置顶、彻底删除，及系列、重定向、用户、站点设置、审计、备份、任务和危险操作；/admin/recycle 的五类统一回收站也仅 admin 可用。" },
    { title: "设置页特别注意", body: "站点设置导航、服务端页面和 GET/PATCH 非公开 settings 均仅 admin 可用；editor 不会看到设置入口，直接访问也会被服务端拒绝。不要用菜单可见性代替权限判断。" },
    { title: "对象与状态边界", body: "批量发布/撤回/置顶仅 admin；editor 批量软删除也只能自己的未发布文章。彻底删除仅 admin 且先进入回收站。普通读者访问未发布、已撤回、过期、回收站和 private 文章按不可见处理。" },
  ],
};

export const errorPrompts: HelpSection = {
  id: "error-prompts",
  title: "统一错误提示与排查",
  items: [
    { title: "编辑器校验", body: "空标题提示“请输入文章标题”，空 Slug 提示“请输入唯一链接标识”，空正文提示“正文不能为空”；定时必须晚于当前，SEO 标题/描述按 60/160 提示。摘要输入框本身最多 300，不存在“超长仍可任意保存”的规则。" },
    { title: "统一 API 响应", body: "成功 code=0；失败返回 HTTP 状态、code、中文 message、data:null、timestamp、requestId，Zod 错误可在 details 给字段路径。响应和 x-request-id 用于日志关联；5xx 对客户端使用通用提示。" },
    { title: "400 / 401 / 403 / 404", body: "400 为字段、JSON、状态或关联校验；401 重新登录；403 为角色、来源或功能关闭；404 可能是不存在，也可能是无权看到的文章。会话过期后台弹重新登录，本地草稿仍需人工核对。" },
    { title: "409 冲突", body: "唯一名称/Slug、文章版本变化、未过期 PostLock、仍被引用的媒体/附件/系列、重复评论等可能返回 409。不要连续盲点重试，先刷新、合并或解除引用。" },
    { title: "413 / 415 / 429", body: "413 为文件或请求过大；415 为 MIME、扩展名、魔数不符或 SVG/不支持类型；429 为触发频率限制，details.retryAfter 可供等待参考。" },
    { title: "上传与保存失败", body: "网络错误、服务器非 JSON 响应、权限和存储失败会显示可读消息；正文图片上传没有逐图自动重试，媒体库有。保存失败先保留/导出内容，再检查网络、会话、版本冲突与日志。" },
  ],
};

export const operations: HelpSection = {
  id: "operations",
  title: "审计、备份与危险操作",
  items: [
    { title: "审计日志", body: "/admin/logs 仅 admin，可按用户/资源/操作/日期筛选并查看 IP、UA 与详情；CSV 导出会脱敏，单次最多 10000 条，超出需缩小范围。文章、导入、媒体、统一回收站恢复/彻底删除、设置、备份和危险操作等写入相应审计，调度也记录系统结果。" },
    { title: "选择性备份", body: "/admin/backup 仅 admin，可导出文章、标签、分类、评论、音乐、设置、用户、友链、留言；逐模块请求、失败可重试。用户密码哈希不导出，二进制媒体不在 JSON 内，必须另备上传目录/S3 与数据库。" },
    { title: "恢复预览", body: "JSON 文件界面最大 20MB，正式请求最大 25MB；先 dryRun 校验 schemaVersion、模块、冲突和逐条计划。预览凭证绑定 admin、文件和策略，15 分钟有效。" },
    { title: "事务导入", body: "备份恢复支持 skip/overwrite，正式导入需输入 RESTORE；单事务任一失败全部回滚。简单 MD、外部平台确认选区和 JSON 备份恢复均为 atomic=true，但文件格式、预览凭证与冲突选项不同。新用户若无可恢复密码哈希需重置密码，成功后无法自动撤销。" },
    { title: "命令行备份", body: "node scripts/backup.mjs；node scripts/restore.mjs <backup-file.json> --validate 先校验，--apply 才执行。生产 PostgreSQL 另建议 pg_dump，并定期做隔离恢复演练。" },
    { title: "危险操作", body: "/admin/danger 仅 admin，所有操作需输入 DANGER，并写 TaskRun 与审计：清缓存、刷新搜索缓存/统计、重置内置设置、按时间永久清日志、事务清空五类回收站、恢复全部内置设置并删自定义设置。" },
    { title: "永久删除边界", body: "危险页不会先自动备份；清空回收站是永久数据库操作，媒体对象存储二进制不计入同一步。文章管理内单独彻底删除需完整标题，统一回收站需输入“彻底删除”；媒体软删除保留物理文件，而统一回收站的媒体彻底删除会尝试清理对应存储文件，这些动作不要混淆。" },
  ],
};

export const accessibility: HelpSection = {
  id: "quality-accessibility",
  title: "性能、安全与可访问性验收",
  items: [
    { title: "性能目标不是测试结论", body: "建议生产构建实测首页 LCP <2.5s、公开 API p95 <500ms、Lighthouse 四项 ≥90；记录设备、网络与视频大小。检查分页 ≤100、图片懒加载、视频后台暂停和慢请求，不把目标写成已达到。" },
    { title: "上传与输入安全", body: "写请求检查同源/角色，Zod 白名单校验，Prisma 参数化；上传检查 MIME/扩展名/魔数/路径，禁 SVG。Markdown 不启用原始 HTML，外链带安全 rel。分析脚本与外部导入文件仍必须来自可信来源。" },
    { title: "会话与密钥", body: "密码 bcrypt 成本 12，JWT HttpOnly/SameSite，生产 Secure；AUTH_SECRET、数据库、S3/OAuth 等密钥只放环境/密钥管理，不写入文章、备份或日志。轮换会话密钥会使用户重新登录。" },
    { title: "键盘与焦点", body: "验收纯键盘导航、编辑、表单、弹窗、图片/相册灯箱；相册 Esc 关闭、左右键切换。检查可见焦点、label/aria、role=status/alert、200% 缩放和 390px 宽度，焦点不能被固定播放器遮挡。" },
    { title: "动效与阅读", body: "正文 14–21px、亮暗主题、图片 alt、语义标题和表格横向滚动需实测；prefers-reduced-motion 下 CSS 动效近零且视频默认海报。WCAG AA 对比度是人工/自动验收目标，不能声称已认证。" },
    { title: "移动与弱网", body: "在 390/768/1280px、横屏、saveData/2g、低电量（可用时）、自动播放禁止、视频 404、后台标签切换下验收；海报必须保留可读性，正文/附件/评论不能被背景失败阻塞。" },
  ],
};

export const checklist: HelpSection = {
  id: "checklist",
  title: "发布与交付验收清单",
  items: [
    { title: "内容与链接", body: "□ 标题/正文非空 □ Slug 唯一且旧链接 301 符合预期 □ 摘要/封面/分类/标签按需填写 □ SEO 回退正确 □ 正文图片 alt、代码语言、表格、脚注、公式在前台真实渲染。" },
    { title: "预览与权限", body: "□ 检查分栏与前台差异 □ 公开/登录/密码/private 分别用正确账号验证 □ 评论/点赞开关验证 □ 附件下载继承权限 □ 原创/许可/来源正确。" },
    { title: "保存与协作", body: "□ 本地草稿恢复可用 □ 服务端自动保存仅限已有 draft □ 版本可恢复且“对比当前”显示增删行 □ 模拟版本 409 能人工合并 □ editor 不能发布/操作他人内容 □ editor 不能读取/恢复他人文章版本。" },
    { title: "发布计划与删除", body: "□ 定时发布在未来且有请求触发调度 □ 定时下线（若 API 设置）到期 withdrawn □ 撤回/五类回收站恢复状态正确 □ 30 天仅提醒且到期未自动删除 □ 彻底删除已备份并使用对应入口的确认文本。" },
    { title: "导入", body: "□ MD ≤20 文件/单 2MB/总 20MB 且先解析预览 □ admin 发布/定时与 editor 仅草稿权限正确 □ MD 任一失败全批回滚 □ 外部 ≤10 文件/单 10MB/总20MB/500篇，dryRun 后勾选且本次选区任一失败全部回滚 □ 冲突策略与覆盖归属明确 □ 图片和复杂 HTML 人工复核。" },
    { title: "背景与移动", body: "□ 保存设置后桌面/超宽/平板/手机无拉伸 □ 手机/弱网/低电/减少动画海报正确 □ 后台暂停 □ 自动播放失败与加载失败可恢复 □ 对比度、流量、后台耗电实测。" },
    { title: "站点与运营", body: "□ 赞助码在 /support 实测 □ 分享二维码指向正式域名 □ 评论/留言审核通过 □ 审计可检索/导出 □ JSON+数据库+媒体完整备份并隔离恢复 □ 危险操作二次确认。" },
    { title: "能力边界", body: "□ 未把 Mermaid 设置当图形渲染 □ 未把 PostGallery 渲染/语法当完整可视化图库后台（仍缺编辑器管理面板） □ 收藏/阅读历史已在 /me 交付并可实测 □ 未把附件/系列/权限 API 字段当编辑器按钮 □ 未把 /calendar 只读视图当可拖动排期日历 □ 未把 OAuth 配置当已连通。" },
  ],
};

export const faq: HelpSection = {
  id: "faq",
  title: "常见问题",
  items: [
    { title: "为什么草稿前台看不到？", body: "draft、pending、scheduled、withdrawn、回收站以及未到 publishedAt 的内容都不对普通读者公开；published 且时间有效才会显示。" },
    { title: "Slug 改后旧链接一定 301 吗？", body: "更新文章会写重定向，但仅目标文章已发布、已到发布时间、未下线、未删除且非 private 时中间件才 301。查询不缓存；草稿、回收站和私密目标不跳转，可在 admin 的 Slug 重定向检查。" },
    { title: "为什么自动保存没有新版本？", body: "已有 draft 的 5 秒服务端 autosave 特意不生成版本；非 autosave 手动保存才递增。新文章只有本地草稿，本地 800ms 保存也不会生成服务端版本。" },
    { title: "版本历史有 diff 吗？", body: "有行级对比：版本历史中展开版本后点“对比当前”，绿色 + 为新增、红色 - 为删除，并显示增删行数。没有字符级高亮或任意两版对比；版本号冲突返回 409，需人工合并。" },
    { title: "为什么 Mermaid 没有图？", body: "当前依赖和 Markdown 组件没有 Mermaid 渲染器，mermaidEnabled 只是配置字段，代码块按源码显示。" },
    { title: "为什么编辑器没有附件、系列或阅读权限？", body: "这些部分已接入 API/前台或独立管理页，但基本 PostEditor 没暴露全部字段。按各章节标明的 API/界面边界使用，不要寻找不存在的按钮。" },
    { title: "可以收藏和查看阅读历史吗？", body: "可以。登录后在文章底部点击“收藏这篇文章”，再点一次取消；在“更多 → 我的星图（/me）”切换“我的收藏”和“阅读历史”。历史在登录阅读时自动记录，可单条删除或一键清空；只显示当前仍可读的文章。未登录调用收藏/历史接口会返回 401。" },
    { title: "导入失败会全部回滚吗？", body: "会。简单 MD、外部平台每次确认的选区及后台 JSON 备份正式导入均为 atomic=true，任一失败则本批文章、覆盖版本和自动创建的分类/标签全部回滚；失败项重试属于新的独立事务。" },
    { title: "回收站满 30 天会自动彻底删除吗？", body: "不会。/admin/recycle 的保留截止只是提醒，到期仍可恢复；admin 可在统一回收站输入“彻底删除”逐项/批量清理，或在危险操作页输入 DANGER 清空五类回收站。" },
    { title: "为什么背景只在手机上显示海报？", body: "默认禁止移动端视频；即使开启，saveData/2g、低电未充电、减少动画仍降级。检查海报地址，而不是把降级当播放故障。" },
    { title: "背景上传多大合适？", body: "硬上限 200MB、180 秒及分辨率限制；建议 H.264 MP4、1080p、8–30 秒、无音轨并尽量 ≤15MB，以实际弱网测试决定。" },
    { title: "定时发布没有准点发生？", body: "先检查未来时间、状态、服务日志和 /admin/tasks。调度由站点/API 请求触发且同进程 15 秒节流，无访问或进程停止时没有独立 cron 准点保证。" },
    { title: "支付二维码在哪里？", body: "通用 paymentQrImage 已核实在 /support 展示；当前文章页不展示赞助码。文章自己的“微信 / 二维码”是自动生成的阅读分享码。" },
  ],
};

export const allHelpSections: HelpSection[] = [
  writingGuide,
  editorToolbar,
  markdownCheatsheet,
  imageUpload,
  autoSave,
  versionHistory,
  writingStandards,
  coverFlow,
  tagCategory,
  seoGuide,
  draftPublish,
  recycleBin,
  readingAccess,
  reviewManagement,
  mediaAndGallery,
  frontendTypo,
  accountFeatures,
  realtimePreview,
  wordCount,
  responsive,
  mdImport,
  externalImport,
  mdImportErrors,
  backgroundGuide,
  siteConfiguration,
  comments,
  permissions,
  errorPrompts,
  operations,
  accessibility,
  checklist,
  faq,
];
