import { parseFrontmatter } from "./md-import";
import { htmlToMarkdown } from "./external-import-html";

export const MAX_EXTERNAL_IMPORT_FILES = 10;
export const MAX_EXTERNAL_IMPORT_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_EXTERNAL_IMPORT_TOTAL_SIZE = 20 * 1024 * 1024;
export const MAX_EXTERNAL_IMPORT_POSTS = 500;

export type ExternalSourceFormat = "wordpress" | "hexo" | "ghost";
export type ExternalSourceSelection = ExternalSourceFormat | "auto";

export interface ExternalSourcePost {
  key: string;
  fileName: string;
  sourceIndex: number;
  sourceId?: string;
  data: Record<string, unknown>;
  content: string;
}

export interface ExternalFileParseResult {
  fileName: string;
  format: ExternalSourceFormat;
  posts: ExternalSourcePost[];
  warnings: string[];
}

export class ExternalImportParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExternalImportParseError";
  }
}

type XmlNode = {
  name: string;
  attributes: Record<string, string>;
  children: XmlNode[];
  text: string;
};

function isNameStart(char: string | undefined) {
  return Boolean(char && /[A-Za-z_:]/.test(char));
}

function isNamePart(char: string | undefined) {
  return Boolean(char && /[A-Za-z0-9_.:-]/.test(char));
}

function decodeXmlEntities(value: string): string {
  let output = "";
  let cursor = 0;
  while (cursor < value.length) {
    const amp = value.indexOf("&", cursor);
    if (amp < 0) {
      output += value.slice(cursor);
      break;
    }
    output += value.slice(cursor, amp);
    const semicolon = value.indexOf(";", amp + 1);
    if (semicolon < 0 || semicolon - amp > 12) throw new ExternalImportParseError("XML 中包含未闭合或无效的实体");
    const entity = value.slice(amp + 1, semicolon);
    const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    if (Object.hasOwn(named, entity)) {
      output += named[entity];
    } else if (/^#(?:x[0-9A-Fa-f]+|[0-9]+)$/.test(entity)) {
      const hexadecimal = entity[1].toLowerCase() === "x";
      const codePoint = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
      const valid = Number.isFinite(codePoint) && (
        codePoint === 0x9 || codePoint === 0xa || codePoint === 0xd ||
        (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
        (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
        (codePoint >= 0x10000 && codePoint <= 0x10ffff)
      );
      if (!valid) throw new ExternalImportParseError("XML 数字实体不是合法的 XML 字符");
      output += String.fromCodePoint(codePoint);
    } else {
      throw new ExternalImportParseError(`XML 中包含不支持的实体：${entity.slice(0, 20)}`);
    }
    cursor = semicolon + 1;
  }
  return output;
}

/** 仅解析 WXR 所需的 XML 子集，不加载外部 DTD，也不允许自定义实体。 */
function parseRestrictedXml(input: string): XmlNode {
  const text = input.replace(/^\uFEFF/, "");
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) throw new ExternalImportParseError("XML 中包含非法控制字符");
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text)) throw new ExternalImportParseError("WXR 不允许 DOCTYPE 或 ENTITY 声明");
  let cursor = 0;
  let root: XmlNode | null = null;
  const stack: XmlNode[] = [];
  let nodeCount = 0;

  const fail = (message: string): never => {
    throw new ExternalImportParseError(`${message}（位置 ${cursor}）`);
  };
  const readName = () => {
    if (!isNameStart(text[cursor])) fail("XML 标签或属性名称无效");
    const start = cursor++;
    while (isNamePart(text[cursor])) cursor++;
    return text.slice(start, cursor);
  };
  const skipSpace = () => { while (/\s/.test(text[cursor] || "")) cursor++; };

  if (text.startsWith("<?xml")) {
    const end = text.indexOf("?>", 5);
    if (end < 0 || end > 512) fail("XML 声明未闭合");
    cursor = end + 2;
  }

  while (cursor < text.length) {
    const lt = text.indexOf("<", cursor);
    if (lt < 0) {
      const tail = text.slice(cursor);
      if (stack.length) stack[stack.length - 1].text += decodeXmlEntities(tail);
      else if (tail.trim()) fail("根元素之外不允许文本");
      cursor = text.length;
      break;
    }
    const plain = text.slice(cursor, lt);
    if (stack.length) stack[stack.length - 1].text += decodeXmlEntities(plain);
    else if (plain.trim()) fail("根元素之外不允许文本");
    cursor = lt;

    if (text.startsWith("<!--", cursor)) {
      const end = text.indexOf("-->", cursor + 4);
      if (end < 0) fail("XML 注释未闭合");
      if (text.slice(cursor + 4, end).includes("--")) fail("XML 注释内容无效");
      cursor = end + 3;
      continue;
    }
    if (text.startsWith("<![CDATA[", cursor)) {
      if (!stack.length) fail("CDATA 必须位于元素内");
      const end = text.indexOf("]]>", cursor + 9);
      if (end < 0) fail("CDATA 未闭合");
      stack[stack.length - 1].text += text.slice(cursor + 9, end);
      cursor = end + 3;
      continue;
    }
    if (text.startsWith("<!", cursor)) fail("WXR 不允许该声明");
    if (text.startsWith("<?", cursor)) fail("WXR 只允许文件开头的 XML 声明");
    if (text.startsWith("</", cursor)) {
      cursor += 2;
      const name = readName();
      skipSpace();
      if (text[cursor] !== ">") fail("结束标签未闭合");
      cursor++;
      const current = stack.pop();
      if (!current || current.name !== name) fail(`结束标签不匹配：${name}`);
      continue;
    }

    cursor++;
    const name = readName();
    if (++nodeCount > 200_000) fail("XML 节点数量超过限制");
    if (stack.length >= 64) fail("XML 嵌套层级超过限制");
    const node: XmlNode = { name, attributes: {}, children: [], text: "" };
    let selfClosing = false;
    while (cursor < text.length) {
      skipSpace();
      if (text.startsWith("/>", cursor)) { selfClosing = true; cursor += 2; break; }
      if (text[cursor] === ">") { cursor++; break; }
      const attributeName = readName();
      if (Object.hasOwn(node.attributes, attributeName)) fail(`重复属性：${attributeName}`);
      skipSpace();
      if (text[cursor] !== "=") fail(`属性 ${attributeName} 缺少等号`);
      cursor++;
      skipSpace();
      const quote = text[cursor];
      if (quote !== '"' && quote !== "'") fail(`属性 ${attributeName} 必须使用引号`);
      cursor++;
      const end = text.indexOf(quote, cursor);
      if (end < 0) fail(`属性 ${attributeName} 未闭合`);
      node.attributes[attributeName] = decodeXmlEntities(text.slice(cursor, end));
      cursor = end + 1;
    }
    if (cursor > text.length || (cursor === text.length && text[cursor - 1] !== ">" && !selfClosing)) fail("开始标签未闭合");

    if (stack.length) stack[stack.length - 1].children.push(node);
    else {
      if (root) fail("XML 只能有一个根元素");
      root = node;
    }
    if (!selfClosing) stack.push(node);
  }
  if (stack.length) throw new ExternalImportParseError(`XML 元素 ${stack[stack.length - 1].name} 未闭合`);
  if (!root) throw new ExternalImportParseError("XML 中没有根元素");
  return root;
}

function child(node: XmlNode, name: string) {
  return node.children.find((entry) => entry.name === name);
}

function nodeText(node: XmlNode | undefined): string {
  if (!node) return "";
  return `${node.text}${node.children.map(nodeText).join("")}`;
}

function childText(node: XmlNode, name: string) {
  return nodeText(child(node, name)).trim();
}

function wordpressDate(value: string, gmt: boolean) {
  const trimmed = value.trim();
  if (!trimmed || /^0{4}-0{2}-0{2}/.test(trimmed)) return "";
  if (gmt && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/.test(trimmed)) return `${trimmed.replace(" ", "T")}Z`;
  return trimmed;
}

export function parseWordPressWxr(input: string, fileName = "wordpress.xml"): ExternalFileParseResult {
  const root = parseRestrictedXml(input);
  if (root.name !== "rss") throw new ExternalImportParseError("不是有效的 WordPress WXR：根元素必须是 rss");
  const channel = child(root, "channel");
  if (!channel) throw new ExternalImportParseError("不是有效的 WordPress WXR：缺少 channel");
  const posts: ExternalSourcePost[] = [];
  const warnings: string[] = [];
  const items = channel.children.filter((node) => node.name === "item");
  for (const [sourceIndex, item] of items.entries()) {
    const postType = childText(item, "wp:post_type") || "post";
    const title = childText(item, "title");
    if (postType !== "post") {
      if (["page", "attachment", "nav_menu_item", "revision"].includes(postType)) continue;
      warnings.push(`已忽略非文章类型 ${postType}：${title || `#${sourceIndex + 1}`}`);
      continue;
    }
    const categories: string[] = [];
    const tags: string[] = [];
    for (const category of item.children.filter((node) => node.name === "category")) {
      const name = nodeText(category).trim();
      if (!name) continue;
      if (category.attributes.domain === "post_tag") tags.push(name);
      else if (!category.attributes.domain || category.attributes.domain === "category") categories.push(name);
    }
    const sourceStatus = childText(item, "wp:status") || "draft";
    const postDate = wordpressDate(childText(item, "wp:post_date_gmt"), true) || wordpressDate(childText(item, "wp:post_date"), false) || childText(item, "pubDate");
    const modified = wordpressDate(childText(item, "wp:post_modified_gmt"), true) || wordpressDate(childText(item, "wp:post_modified"), false);
    const sourceId = childText(item, "wp:post_id") || childText(item, "guid") || undefined;
    posts.push({
      key: `${fileName}#${sourceIndex}`,
      fileName,
      sourceIndex,
      sourceId,
      data: {
        title,
        slug: childText(item, "wp:post_name"),
        excerpt: htmlToMarkdown(childText(item, "excerpt:encoded") || childText(item, "description")),
        date: postDate,
        updated: modified,
        status: sourceStatus,
        visibility: sourceStatus === "private" || childText(item, "wp:post_password") ? "private" : "public",
        pinned: childText(item, "wp:is_sticky") === "1",
        categories,
        tags,
        sourceUrl: childText(item, "link"),
        sourceId,
      },
      content: htmlToMarkdown(nodeText(child(item, "content:encoded")).trim() || childText(item, "description")),
    });
  }
  return { fileName, format: "wordpress", posts, warnings };
}

export function parseHexoMarkdown(input: string, fileName = "hexo.md"): ExternalFileParseResult {
  const { data: frontmatter, content } = parseFrontmatter(input);
  const photos = Array.isArray(frontmatter.photos) ? frontmatter.photos : [];
  const data: Record<string, unknown> = {
    ...frontmatter,
    slug: frontmatter.slug || "",
    excerpt: frontmatter.excerpt || frontmatter.description || "",
    cover: frontmatter.cover || frontmatter.thumbnail || photos[0] || "",
    status: frontmatter.draft === true || frontmatter.published === false ? "draft" : "published",
    updated: frontmatter.updated || frontmatter.updated_at || "",
    filename: fileName.replace(/\.(?:md|markdown)$/i, ""),
  };
  return {
    fileName,
    format: "hexo",
    posts: [{ key: `${fileName}#0`, fileName, sourceIndex: 0, data, content }],
    warnings: [],
  };
}

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

export function mobiledocToMarkdown(value: string): string {
  if (!value) return "";
  try {
    const doc = object(JSON.parse(value));
    const sections = doc && Array.isArray(doc.sections) ? doc.sections : [];
    const markerText = (markers: unknown): string => {
      if (!Array.isArray(markers)) return "";
      return markers.map((marker) => Array.isArray(marker) ? stringValue(marker[marker.length - 1]) : "").join("");
    };
    return sections.map((section): string => {
      if (!Array.isArray(section)) return "";
      if (section[0] === 1) {
        const tag = stringValue(section[1]).toLowerCase();
        const textValue = markerText(section[2]);
        if (/^h[1-6]$/.test(tag)) return `${"#".repeat(Number(tag[1]))} ${textValue}`;
        if (tag === "blockquote") return `> ${textValue}`;
        if (tag === "pre" || tag === "code") return `\`\`\`\n${textValue}\n\`\`\``;
        return textValue;
      }
      if (section[0] === 2) return `![](${stringValue(section[1])})`;
      if (section[0] === 3) {
        const ordered = stringValue(section[1]).toLowerCase() === "ol";
        const items = Array.isArray(section[2]) ? section[2] : [];
        return items.map((item, index) => `${ordered ? `${index + 1}.` : "-"} ${markerText(item)}`).join("\n");
      }
      if (section[0] === 10) {
        const cardName = stringValue(section[1]).toLowerCase();
        const payload = object(section[2]);
        if (cardName === "markdown") return stringValue(payload?.markdown);
        if (cardName === "html") return htmlToMarkdown(stringValue(payload?.html));
        if (cardName === "code") return `\`\`\`${stringValue(payload?.language)}\n${stringValue(payload?.code)}\n\`\`\``;
        if (cardName === "image") return `![${stringValue(payload?.alt)}](${stringValue(payload?.src)})`;
      }
      return "";
    }).filter(Boolean).join("\n\n");
  } catch {
    return "";
  }
}

export function lexicalToMarkdown(value: string): string {
  if (!value) return "";
  try {
    const root = JSON.parse(value) as unknown;
    let visited = 0;
    const walk = (node: unknown, depth = 0): string => {
      if (depth > 64 || ++visited > 200_000) throw new ExternalImportParseError("Ghost Lexical 内容嵌套或节点数量超过限制");
      if (Array.isArray(node)) return node.map((entry) => walk(entry, depth + 1)).join("");
      const record = object(node);
      if (!record) return "";
      const ownText = stringValue(record.text);
      const children = Array.isArray(record.children) ? walk(record.children, depth + 1) : "";
      const textValue = `${ownText}${children}`;
      if (["paragraph", "heading", "quote", "listitem"].includes(stringValue(record.type))) return `${textValue}\n\n`;
      if (record.type === "linebreak") return "\n";
      return textValue;
    };
    return walk(root).trim();
  } catch (error) {
    if (error instanceof ExternalImportParseError) throw error;
    return "";
  }
}

function ghostPosts(root: unknown): { posts: Record<string, unknown>[]; data: Record<string, unknown> } {
  const parsed = object(root);
  if (!parsed) throw new ExternalImportParseError("Ghost JSON 根节点必须是对象");
  const candidates: Record<string, unknown>[] = [parsed];
  if (Array.isArray(parsed.db)) {
    for (const entry of parsed.db) {
      const record = object(entry);
      if (record) candidates.push(record);
      const data = object(record?.data);
      if (data) candidates.push(data);
    }
  }
  const directData = object(parsed.data);
  if (directData) candidates.push(directData);
  for (const candidate of candidates) {
    if (Array.isArray(candidate.posts)) {
      const data = object(candidate.data) || (Array.isArray(candidate.tags) || Array.isArray(candidate.posts_tags) ? candidate : directData) || {};
      return { posts: candidate.posts.map(object).filter((post): post is Record<string, unknown> => Boolean(post)), data };
    }
  }
  throw new ExternalImportParseError("Ghost JSON 中未找到 db[].data.posts 或 posts 数组");
}

export function parseGhostJson(input: string, fileName = "ghost.json"): ExternalFileParseResult {
  let root: unknown;
  try { root = JSON.parse(input); } catch { throw new ExternalImportParseError("Ghost JSON 格式不正确"); }
  const { posts, data } = ghostPosts(root);
  const tagNames = new Map<string, string>();
  if (Array.isArray(data.tags)) {
    for (const rawTag of data.tags) {
      const tag = object(rawTag);
      const id = stringValue(tag?.id);
      const name = stringValue(tag?.name) || stringValue(tag?.slug);
      if (id && name) tagNames.set(id, name);
    }
  }
  const tagsByPost = new Map<string, string[]>();
  if (Array.isArray(data.posts_tags)) {
    for (const rawRelation of data.posts_tags) {
      const relation = object(rawRelation);
      const postId = stringValue(relation?.post_id);
      const tagId = stringValue(relation?.tag_id);
      const name = tagNames.get(tagId);
      if (postId && name) tagsByPost.set(postId, [...(tagsByPost.get(postId) || []), name]);
    }
  }
  const warnings: string[] = [];
  const articlePosts = posts.filter((post) => !stringValue(post.type) || stringValue(post.type) === "post");
  if (articlePosts.length !== posts.length) warnings.push(`已忽略 ${posts.length - articlePosts.length} 个 Ghost 页面或非文章条目`);
  const result = articlePosts.map((post, sourceIndex): ExternalSourcePost => {
    const id = stringValue(post.id) || undefined;
    const html = stringValue(post.html);
    const plaintext = stringValue(post.plaintext);
    const mobiledoc = stringValue(post.mobiledoc);
    const lexical = stringValue(post.lexical);
    const embeddedTags = Array.isArray(post.tags) ? post.tags.map((tag) => typeof tag === "string" ? tag : stringValue(object(tag)?.name) || stringValue(object(tag)?.slug)).filter(Boolean) : [];
    const status = stringValue(post.status) || "draft";
    const visibility = stringValue(post.visibility) || "public";
    if (status === "published" && visibility !== "public") warnings.push(`${stringValue(post.title) || id || `#${sourceIndex + 1}`} 为非公开文章，保留来源可见性`);
    return {
      key: `${fileName}#${sourceIndex}`,
      fileName,
      sourceIndex,
      sourceId: id,
      data: {
        title: stringValue(post.title),
        slug: stringValue(post.slug),
        excerpt: stringValue(post.custom_excerpt) || stringValue(post.excerpt),
        date: stringValue(post.published_at) || stringValue(post.created_at),
        updated: stringValue(post.updated_at),
        status,
        visibility,
        pinned: post.featured === true,
        cover: stringValue(post.feature_image),
        tags: [...(id ? tagsByPost.get(id) || [] : []), ...embeddedTags],
        categories: [],
        html,
        plaintext,
        mobiledoc,
        lexical,
        sourceId: id || "",
        sourceUrl: stringValue(post.url),
      },
      content: htmlToMarkdown(html) || mobiledocToMarkdown(mobiledoc) || lexicalToMarkdown(lexical) || plaintext,
    };
  });
  return { fileName, format: "ghost", posts: result, warnings };
}

export function detectExternalFormat(fileName: string, input: string): ExternalSourceFormat {
  const lower = fileName.toLowerCase();
  if (/\.(?:md|markdown)$/.test(lower)) return "hexo";
  if (/\.json$/.test(lower)) return "ghost";
  if (/\.(?:xml|wxr)$/.test(lower)) return "wordpress";
  const beginning = input.replace(/^\uFEFF/, "").trimStart().slice(0, 200);
  if (beginning.startsWith("{") || beginning.startsWith("[")) return "ghost";
  if (beginning.startsWith("---")) return "hexo";
  if (beginning.startsWith("<?xml") || beginning.startsWith("<rss")) return "wordpress";
  throw new ExternalImportParseError(`${fileName} 无法识别，请选择 WordPress、Hexo 或 Ghost 格式`);
}

export function parseExternalFile(fileName: string, input: string, selection: ExternalSourceSelection = "auto"): ExternalFileParseResult {
  if (Buffer.byteLength(input, "utf8") > MAX_EXTERNAL_IMPORT_FILE_SIZE) throw new ExternalImportParseError(`${fileName} 超过单文件大小限制`);
  const format = selection === "auto" ? detectExternalFormat(fileName, input) : selection;
  const extensionMatches = format === "wordpress" ? /\.(?:xml|wxr)$/i.test(fileName)
    : format === "hexo" ? /\.(?:md|markdown)$/i.test(fileName)
      : /\.json$/i.test(fileName);
  if (!extensionMatches && selection !== "auto") throw new ExternalImportParseError(`${fileName} 的扩展名与所选格式不符`);
  const result = format === "wordpress" ? parseWordPressWxr(input, fileName)
    : format === "hexo" ? parseHexoMarkdown(input, fileName)
      : parseGhostJson(input, fileName);
  if (result.posts.length > MAX_EXTERNAL_IMPORT_POSTS) throw new ExternalImportParseError(`${fileName} 的文章数量超过限制`);
  return result;
}
