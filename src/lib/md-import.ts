import type { Prisma } from "@prisma/client";
import { ApiError } from "./api";
import { prisma } from "./db";
import { syncTagCounts } from "./posts";
import { getSetting } from "./settings";
import { makeExcerpt, readingTime, slugify } from "./utils";

export type ConflictStrategy = "skip" | "rename" | "overwrite";
type Actor = { id: string; role: string };
type Db = typeof prisma | Prisma.TransactionClient;

export interface ImportOptions {
  publish?: boolean;
  scheduledAt?: string | null;
  categoryId?: string | null;
  appendTagIds?: string[];
  conflict?: ConflictStrategy;
  dryRun?: boolean;
}

export interface ImportResult {
  file: string;
  ok: boolean;
  action: "created" | "overwritten" | "skipped" | "failed";
  title?: string;
  slug?: string;
  postId?: string;
  status?: string;
  excerpt?: string;
  cover?: string | null;
  tags?: string[];
  categories?: string[];
  contentPreview?: string;
  conflict?: { id: string; title: string; slug: string; kind: "slug" | "title" | "both" } | null;
  tagIds?: string[];
  errors: string[];
  warnings: string[];
}

export interface ParsedFile {
  fileName: string;
  raw: string;
  data: Record<string, unknown>;
  content: string;
}

/** 轻量 frontmatter 解析：支持标量、行内数组 [a,b]、块级列表 `- item`。 */
export function parseFrontmatter(raw: string): { data: Record<string, unknown>; content: string } {
  const text = raw.replace(/^\uFEFF/, "");
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, content: text };
  const block = match[1];
  const content = match[2];
  const data: Record<string, unknown> = {};
  const lines = block.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!m) { i++; continue; }
    const key = m[1];
    const rest = m[2].trim();
    if (rest === "") {
      const items: string[] = [];
      let j = i + 1;
      while (j < lines.length && /^\s*-\s+/.test(lines[j])) {
        items.push(lines[j].replace(/^\s*-\s+/, "").replace(/^["']|["']$/g, "").trim());
        j++;
      }
      data[key] = items;
      i = j;
      continue;
    }
    if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = rest.slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else {
      const unquoted = rest.replace(/^["']|["']$/g, "");
      if (unquoted === "true") data[key] = true;
      else if (unquoted === "false") data[key] = false;
      else if (/^-?\d+$/.test(unquoted)) data[key] = Number(unquoted);
      else data[key] = unquoted;
    }
    i++;
  }
  return { data, content };
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === "string" && value.trim()) return value.split(",").map((s) => s.trim()).filter(Boolean);
  return [];
}
function asString(value: unknown): string {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
}

/**
 * 解析文章标题，按优先级回退：
 *   1. frontmatter 中的 title 字段
 *   2. 正文开头的第一个 # 一级标题（同时从正文中移除该行及紧随空行，避免正文重复渲染标题）
 *   3. 文件名（去掉 .md / .markdown 扩展名）
 * 返回 title 与（可能已移除标题行的）content。
 */
export function resolveTitle(parsed: ParsedFile): { title: string; content: string } {
  const fmTitle = asString(parsed.data.title).trim();
  if (fmTitle) return { title: fmTitle, content: parsed.content };

  // 匹配正文开头的 ATX 一级标题：允许前导空行，标题文本后可带闭合 #
  const heading = parsed.content.match(/^(?:\r?\n)*#\s+(.+?)\s*#*\s*(?:\r?\n|$)/);
  if (heading) {
    const title = heading[1].trim();
    const start = parsed.content.indexOf(heading[0]);
    const after = parsed.content.slice(start + heading[0].length);
    // 移除标题行后紧随的空行，避免正文开头留下大块空白
    const content = parsed.content.slice(0, start) + after.replace(/^\r?\n+/, "");
    return { title, content };
  }

  const title = parsed.fileName.replace(/\.(md|markdown)$/i, "").trim();
  return { title, content: parsed.content };
}

export function validateParsed(parsed: ParsedFile): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { data, content, fileName } = parsed;
  const raw = parsed.raw.replace(/^\uFEFF/, "");
  if (/^---\r?\n/.test(raw) && !/^---\r?\n[\s\S]*?\r?\n---\r?\n?/.test(raw)) errors.push("frontmatter 格式错误：缺少结束的 --- 分隔线");
  const { title } = resolveTitle(parsed);
  if (!title) errors.push("title 字段缺失或为空（文章标题必填）");
  else if (title.length > 120) errors.push("title 不能超过 120 个字符");
  const slug = asString(data.slug).trim();
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) warnings.push(`slug "${slug}" 格式不规范，将自动转换为英文短横线格式`);
  if (slugify(slug || title).length > 160) errors.push("slug 转换后不能超过 160 个字符");
  const date = asString(data.date);
  if (date && Number.isNaN(new Date(date).getTime())) errors.push(`date "${date}" 不是合法日期`);
  const tags = asStringArray(data.tags);
  if (data.tags !== undefined && !Array.isArray(data.tags) && typeof data.tags !== "string") errors.push("tags 必须是数组或逗号分隔字符串");
  if (tags.length > 30) warnings.push(`标签数量 ${tags.length} 超过 30，将截取前 30 个`);
  if (data.categories !== undefined && !Array.isArray(data.categories) && typeof data.categories !== "string") errors.push("categories 必须是数组或逗号分隔字符串");
  const cover = asString(data.cover);
  if (cover && !/^https?:\/\//i.test(cover) && !cover.startsWith("/")) errors.push(`cover "${cover}" 必须是站内绝对路径或 HTTP(S) URL`);
  if (cover.length > 2000) errors.push("cover URL 不能超过 2000 个字符");
  const excerpt = asString(data.excerpt);
  if (excerpt.length > 500) errors.push(`摘要长度 ${excerpt.length} 超过 500`);
  const seoTitle = asString(data.seoTitle);
  if (seoTitle.length > 100) errors.push("seoTitle 不能超过 100 个字符");
  const seoDescription = asString(data.seoDescription);
  if (seoDescription.length > 300) errors.push("seoDescription 不能超过 300 个字符");
  if (!content.trim()) errors.push("正文为空");
  if (content.length > 2_000_000) errors.push("正文超过 2,000,000 字符上限");
  if (parsed.raw.includes("\uFFFD")) errors.push("文件包含无法解码的字符，请转换为 UTF-8 编码后重试");
  if (!fileName.toLowerCase().endsWith(".md") && !fileName.toLowerCase().endsWith(".markdown")) errors.push("文件扩展名不是 .md / .markdown");

  const images = [...content.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)/g)];
  for (const image of images.slice(0, 50)) {
    const alt = image[1].trim();
    const url = image[2].trim();
    if (!alt) warnings.push(`图片 ${url} 缺少 alt，请在编辑器中补充替代文本`);
    if (!/^https?:\/\//i.test(url) && !url.startsWith("/")) warnings.push(`本地相对路径图片 ${url} 不会自动上传，请先上传到媒体库并替换引用`);
  }
  if (images.length > 50) warnings.push("正文图片超过 50 张，建议拆分为多篇文章以改善加载性能");
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

async function resolveTagIds(db: Db, names: string[], write: boolean): Promise<{ ids: string[]; created: string[] }> {
  const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))].slice(0, 30);
  const ids: string[] = [];
  const created: string[] = [];
  for (const name of unique) {
    const slug = slugify(name);
    let tag = await db.tag.findFirst({ where: { OR: [{ slug }, { name }] } });
    if (!tag && write) {
      tag = await db.tag.create({ data: { name, slug } });
      created.push(name);
    }
    if (tag) ids.push(tag.id);
  }
  return { ids, created };
}

async function resolveCategoryId(db: Db, name: string | undefined, fallback: string | null | undefined, write: boolean): Promise<{ id: string | null; created: boolean }> {
  if (fallback) {
    const category = await db.category.findUnique({ where: { id: fallback }, select: { id: true } });
    if (!category) throw new ApiError(400, "导入目标分类不存在，请重新选择");
    return { id: fallback, created: false };
  }
  if (!name) return { id: null, created: false };
  const slug = slugify(name);
  let category = await db.category.findFirst({ where: { OR: [{ slug }, { name }] } });
  if (!category && write) {
    category = await db.category.create({ data: { name, slug } });
    return { id: category.id, created: true };
  }
  return { id: category?.id || null, created: false };
}

async function uniqueSlug(db: Db, base: string): Promise<string> {
  for (let n = 2; n < 10_000; n++) {
    const candidate = `${base}-${n}`;
    if (!await db.post.findFirst({ where: { slug: candidate, deletedAt: null }, select: { id: true } })) return candidate;
  }
  throw new ApiError(409, "无法生成唯一 Slug，请修改原文件中的 slug");
}

function statusFor(parsed: ParsedFile, options: ImportOptions) {
  const draftFlag = parsed.data.draft === true || asString(parsed.data.draft).toLowerCase() === "true";
  if (draftFlag) return "draft";
  if (options.scheduledAt) return "scheduled";
  return options.publish ? "published" : "draft";
}

async function importOne(db: Db, parsed: ParsedFile, options: ImportOptions, actor: Actor, write: boolean): Promise<ImportResult> {
  const result: ImportResult = { file: parsed.fileName, ok: false, action: "failed", errors: [], warnings: [] };
  try {
    const { errors, warnings } = validateParsed(parsed);
    result.warnings.push(...warnings);
    if (errors.length) { result.errors.push(...errors); return result; }

    const data = parsed.data;
    const { title, content: normalizedContent } = resolveTitle(parsed);
    const originalSlug = slugify(asString(data.slug).trim() || title);
    const content = normalizedContent.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const tags = [...asStringArray(data.tags), ...(options.appendTagIds || [])];
    const categories = asStringArray(data.categories);
    const cover = asString(data.cover) || null;
    const excerptLength = Math.min(600, Math.max(80, Math.round(Number(await getSetting("autoExcerptLength")) || 240)));
    const excerpt = asString(data.excerpt).trim() || makeExcerpt(content, excerptLength);
    const seoTitle = asString(data.seoTitle).trim() || null;
    const seoDescription = asString(data.seoDescription).trim() || excerpt.slice(0, 300) || null;
    const pinned = data.pinned === true || asString(data.pinned).toLowerCase() === "true";
    const status = statusFor(parsed, options);
    const publishedAt = asString(data.date) ? new Date(asString(data.date)) : null;
    const scheduledAt = options.scheduledAt ? new Date(options.scheduledAt) : null;
    if (scheduledAt && (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now())) {
      result.errors.push("定时发布时间无效或早于当前时间"); return result;
    }
    if (actor.role !== "admin" && (status === "published" || status === "scheduled")) {
      result.errors.push("editor 可导入草稿，但不能直接发布或定时发布，请关闭发布选项后重试"); return result;
    }
    if (options.publish && options.scheduledAt) {
      result.errors.push("立即发布与定时发布不能同时选择"); return result;
    }

    let slug = originalSlug;
    const conflicts = await db.post.findMany({ where: { deletedAt: null, OR: [{ slug: originalSlug }, { title }] }, select: { id: true, title: true, slug: true, authorId: true }, take: 2 });
    const conflict = conflicts[0];
    const strategy = options.conflict || "skip";
    if (conflicts.length > 1 && strategy === "overwrite") {
      result.errors.push("标题与 Slug 分别命中不同文章，无法安全覆盖；请选择重命名或跳过"); return result;
    }
    if (conflict) {
      result.conflict = { id: conflict.id, title: conflict.title, slug: conflict.slug, kind: conflict.title === title && conflict.slug === originalSlug ? "both" : conflict.slug === originalSlug ? "slug" : "title" };
      if (strategy === "skip") {
        Object.assign(result, { action: "skipped", ok: true, title, slug: conflict.slug, postId: conflict.id, status: "skipped", excerpt, cover, categories, contentPreview: content.split("\n").slice(0, 12).join("\n") });
        result.warnings.push(`检测到${result.conflict.kind === "title" ? "标题" : "Slug"}冲突，按策略跳过：${conflict.slug}`);
        return result;
      }
      if (strategy === "rename") slug = await uniqueSlug(db, originalSlug);
      if (strategy === "overwrite" && actor.role === "editor" && conflict.authorId !== actor.id) {
        result.errors.push("editor 只能覆盖自己创建的文章，请选择重命名或跳过"); return result;
      }
    }

    const { ids: tagIds, created: createdTags } = await resolveTagIds(db, tags, write);
    const cat = await resolveCategoryId(db, categories[0], options.categoryId, write);
    if (!write) {
      Object.assign(result, { ok: true, action: conflict && strategy === "overwrite" ? "overwritten" : "created", title, slug, postId: conflict?.id, status, excerpt, cover, tags: [...new Set(tags)].slice(0, 30), categories, contentPreview: content.split("\n").slice(0, 12).join("\n") });
      if (conflict && strategy === "rename") result.warnings.push(`Slug 冲突，导入时将使用 ${slug}`);
      if (conflict && strategy === "overwrite") result.warnings.push(`确认后将覆盖 ${conflict.title}，当前内容会保留为新历史版本之前的一个版本`);
      return result;
    }

    if (createdTags.length) result.warnings.push(`自动创建标签：${createdTags.join("、")}`);
    if (cat.created) result.warnings.push(`自动创建分类：${categories[0]}`);
    const now = new Date();
    const reviewStatus = status === "published" ? "approved" : "draft";
    const shared = {
      title, slug, content, excerpt, cover, status, pinned, seoTitle, seoDescription, categoryId: cat.id,
      scheduledAt: status === "scheduled" ? scheduledAt : null,
      publishedAt: status === "published" ? publishedAt || now : publishedAt,
      readingTime: readingTime(content), reviewStatus,
      reviewedAt: status === "published" ? now : null,
      reviewedById: status === "published" ? actor.id : null,
      submittedAt: null,
    };

    let postId: string;
    if (conflict && strategy === "overwrite") {
      const existing = await db.post.findUniqueOrThrow({ where: { id: conflict.id }, select: { version: true, slug: true } });
      const updated = await db.post.update({
        where: { id: conflict.id },
        data: {
          ...shared, version: { increment: 1 },
          tags: { deleteMany: {}, create: [...new Set(tagIds)].map((tagId) => ({ tagId })) },
          versions: { create: { title, content, excerpt, version: existing.version + 1 } },
        },
        select: { id: true },
      });
      if (existing.slug !== slug) await db.postRedirect.upsert({ where: { oldSlug: existing.slug }, update: { postId: updated.id }, create: { oldSlug: existing.slug, postId: updated.id } });
      postId = updated.id;
      result.action = "overwritten";
      result.warnings.push(`已覆盖已有文章：${existing.slug}；原内容仍保留在版本历史中`);
    } else {
      const created = await db.post.create({
        data: {
          ...shared, authorId: actor.id,
          tags: { create: [...new Set(tagIds)].map((tagId) => ({ tagId })) },
          versions: { create: { title, content, excerpt, version: 1 } },
        },
        select: { id: true },
      });
      postId = created.id;
      result.action = "created";
    }
    Object.assign(result, { ok: true, title, slug, postId, status, excerpt, cover, tags: [...new Set(tags)].slice(0, 30), categories, tagIds, contentPreview: content.split("\n").slice(0, 12).join("\n") });
    return result;
  } catch (error) {
    result.errors.push(error instanceof Error ? error.message : "未知导入错误");
    result.ok = false;
    result.action = "failed";
    return result;
  }
}

class BatchRejected extends Error {
  constructor(public results: ImportResult[]) { super("导入批次未提交"); }
}

function rollbackResults(results: ImportResult[]): ImportResult[] {
  return results.map((result) => result.ok && result.action !== "skipped"
    ? { ...result, ok: false, action: "failed", postId: undefined, errors: [...result.errors, "同批次存在失败项，事务已回滚，本文件也未写入"] }
    : result);
}

export async function importMarkdownFile(parsed: ParsedFile, options: ImportOptions, authorId: string): Promise<ImportResult> {
  const results = await importMarkdownBatch([parsed], options, { id: authorId, role: "admin" });
  return results[0];
}

export async function importMarkdownBatch(parsedFiles: ParsedFile[], options: ImportOptions, actor: Actor): Promise<ImportResult[]> {
  const preview: ImportResult[] = [];
  for (const file of parsedFiles) preview.push(await importOne(prisma, file, options, actor, false));
  if (options.dryRun) return preview;
  if (preview.some((result) => !result.ok)) return rollbackResults(preview);

  let committed: ImportResult[];
  try {
    committed = await prisma.$transaction(async (tx) => {
      const results: ImportResult[] = [];
      for (const file of parsedFiles) {
        const result = await importOne(tx, file, options, actor, true);
        results.push(result);
        if (!result.ok) throw new BatchRejected(results);
      }
      return results;
    }, { maxWait: 10_000, timeout: 30_000 });
  } catch (error) {
    if (error instanceof BatchRejected) {
      const attempted = new Map(error.results.map((result) => [result.file, result]));
      return rollbackResults(preview.map((result) => attempted.get(result.file) || { ...result, errors: [...result.errors, "同批次前序文件失败，本文件未执行，事务已回滚"] }));
    }
    return rollbackResults(preview.map((result) => ({ ...result, errors: [...result.errors, error instanceof Error ? `事务未提交：${error.message}` : "事务未提交"] })));
  }
  const tagIds = committed.flatMap((result) => result.tagIds || []);
  if (tagIds.length) await syncTagCounts(tagIds);
  return committed;
}

export const MAX_IMPORT_FILES = 20;
export const MAX_IMPORT_FILE_SIZE = 2 * 1024 * 1024;
export const MAX_IMPORT_TOTAL_SIZE = 20 * 1024 * 1024;

export const markdownTemplate = `---
title: 我的第一篇导入文章
slug: my-first-imported-post
date: 2026-01-01
tags:
  - 导入
  - Markdown
categories:
  - 随笔
cover: https://example.com/cover.jpg
excerpt: 这是文章摘要，留空则由系统根据正文生成。
seoTitle: SEO 标题，留空使用文章标题
seoDescription: SEO 描述，留空使用摘要
pinned: false
draft: true
---

# 标题

正文从这里开始。支持 **粗体**、*斜体*、~~删除线~~、\`行内代码\`。

- 无序列表项
- 另一个项

1. 有序列表
2. 第二项

> 引用文字

\`\`\`ts
const hello = "world";
\`\`\`

| 列 A | 列 B |
| --- | --- |
| 1 | 2 |

- [x] 已完成任务
- [ ] 待办任务

[链接](https://example.com)
![图片](https://example.com/image.jpg)
`;
