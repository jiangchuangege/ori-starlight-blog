import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { createPost, syncTagCounts, updatePost } from "./posts";
import { validateParsed, type ConflictStrategy, type ImportResult, type ParsedFile } from "./md-import";
import { lexicalToMarkdown, mobiledocToMarkdown, type ExternalSourcePost } from "./external-import-parser";
import { htmlToMarkdown } from "./external-import-html";
import { postSchema } from "./validators";
import { slugify } from "./utils";

export type ExternalFieldMapping = {
  title: "source" | "filename";
  slug: "source" | "title" | "filename";
  excerpt: "source" | "generated";
  content: "auto" | "html" | "mobiledoc" | "lexical" | "plaintext";
  status: "source" | "draft" | "published";
  publishedAt: "source" | "now";
  tags: "source" | "ignore";
  categories: "source" | "ignore";
  cover: "source" | "ignore";
};

export const defaultExternalFieldMapping: ExternalFieldMapping = {
  title: "source",
  slug: "source",
  excerpt: "source",
  content: "auto",
  status: "draft",
  publishedAt: "source",
  tags: "source",
  categories: "source",
  cover: "source",
};

export interface ExternalImportOptions {
  dryRun?: boolean;
  conflict?: ConflictStrategy;
  categoryId?: string | null;
  appendTags?: string[];
  fieldMapping?: Partial<ExternalFieldMapping>;
}

export interface ExternalImportResult extends ImportResult {
  key: string;
  sourceId?: string;
  format?: string;
}

export interface ExternalImportSummary {
  total: number;
  success: number;
  created: number;
  overwritten: number;
  skipped: number;
  failed: number;
  dryRun: boolean;
  atomic: true;
}

type CreatePostInput = Parameters<typeof createPost>[0];
type UpdatePostInput = Parameters<typeof updatePost>[1];

type PreparedPost = {
  source: ExternalSourcePost;
  parsed: ParsedFile;
  mapping: ExternalFieldMapping;
  warnings: string[];
  sourceVisibility: string;
};

type ExternalImportActor = { id: string; role: "admin" | "editor" | "user" };
type Db = typeof prisma | Prisma.TransactionClient;

function asString(value: unknown): string {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(asString).map((entry) => entry.trim()).filter(Boolean);
  if (typeof value === "string") return value.split(",").map((entry) => entry.trim()).filter(Boolean);
  return [];
}

function contentFor(source: ExternalSourcePost, mode: ExternalFieldMapping["content"]): string {
  if (mode === "auto") return source.content;
  const value = asString(source.data[mode]);
  if (mode === "mobiledoc") return mobiledocToMarkdown(value);
  if (mode === "lexical") return lexicalToMarkdown(value);
  if (mode === "html") return htmlToMarkdown(value);
  return value;
}

function sourceStatus(value: unknown): CreatePostInput["status"] {
  const status = asString(value).trim().toLowerCase();
  if (["publish", "published"].includes(status)) return "published";
  if (["future", "scheduled"].includes(status)) return "scheduled";
  if (["pending", "pending-review"].includes(status)) return "pending";
  return "draft";
}

function preparePost(source: ExternalSourcePost, options: ExternalImportOptions): PreparedPost {
  const mapping = { ...defaultExternalFieldMapping, ...options.fieldMapping };
  const fileBase = source.fileName.replace(/\.(?:xml|wxr|json|md|markdown)$/i, "").split(/[\\/]/).pop() || `post-${source.sourceIndex + 1}`;
  const originalTitle = asString(source.data.title).trim();
  const title = mapping.title === "filename" ? fileBase : originalTitle;
  const originalSlug = asString(source.data.slug).trim();
  const slug = mapping.slug === "filename" ? fileBase : mapping.slug === "title" ? title : originalSlug || title;
  const rawDate = asString(source.data.date).trim();
  const content = contentFor(source, mapping.content).replace(/\r\n?/g, "\n");
  const sourceVisibility = asString(source.data.visibility).trim().toLowerCase() || "public";
  let status = mapping.status === "source" ? sourceStatus(source.data.status) : mapping.status;
  const warnings: string[] = [];
  if (mapping.status === "source" && sourceVisibility !== "public" && status === "published") {
    status = "draft";
    warnings.push("来源文章为非公开可见，已改为草稿以避免意外公开");
  }
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const normalizedDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : rawDate;
  const scheduledDate = status === "scheduled" ? normalizedDate : "";
  if (status === "scheduled" && (!scheduledDate || Number.isNaN(new Date(scheduledDate).getTime()) || new Date(scheduledDate).getTime() <= Date.now())) {
    status = "draft";
    warnings.push("来源定时时间无效或已过期的，已改为草稿");
  }
  const publishedAt = status === "published"
    ? mapping.publishedAt === "now" || !normalizedDate ? new Date().toISOString() : normalizedDate
    : null;
  const sourceTags = mapping.tags === "ignore" ? [] : asStringArray(source.data.tags);
  const tags = [...sourceTags, ...(options.appendTags || [])];
  const categories = mapping.categories === "ignore" ? [] : asStringArray(source.data.categories);
  const data: Record<string, unknown> = {
    ...source.data,
    title,
    slug,
    excerpt: mapping.excerpt === "generated" ? "" : asString(source.data.excerpt).trim(),
    cover: mapping.cover === "ignore" ? "" : asString(source.data.cover).trim(),
    date: rawDate,
    tags,
    categories,
    draft: status !== "published",
    status,
    publishedAt,
    scheduledAt: scheduledDate || null,
    visibility: sourceVisibility === "public" ? "public" : "private",
  };
  return {
    source,
    mapping,
    parsed: { fileName: `${source.fileName}.md`, raw: "", data, content },
    warnings,
    sourceVisibility,
  };
}

function validationErrors(prepared: PreparedPost, input: CreatePostInput): string[] {
  const errors: string[] = [];
  const basic = validateParsed(prepared.parsed);
  errors.push(...basic.errors);
  const tags = asStringArray(prepared.parsed.data.tags);
  if (tags.some((tag) => tag.length > 80)) errors.push("来源或追加标签不能超过 80 个字符");
  const category = asStringArray(prepared.parsed.data.categories)[0];
  if (category && category.length > 80) errors.push("来源分类不能超过 80 个字符");
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "文章";
      if (!errors.some((error) => error.includes(path))) errors.push(`${path}: ${issue.message}`);
    }
  }
  return errors;
}

async function resolveTagIds(db: Db, names: string[], dryRun: boolean, warnings: string[]) {
  const ids: string[] = [];
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))].slice(0, 30);
  for (const name of unique) {
    if (name.length > 80) throw new Error(`标签“${name.slice(0, 40)}”超过 80 个字符`);
    const slug = slugify(name);
    let tag = await db.tag.findFirst({ where: { OR: [{ slug }, { name }] } });
    if (!tag && dryRun) {
      warnings.push(`将自动创建标签：${name}`);
      continue;
    }
    if (!tag) tag = await db.tag.create({ data: { name, slug } });
    ids.push(tag.id);
  }
  return ids;
}

async function resolveCategory(db: Db, prepared: PreparedPost, options: ExternalImportOptions, warnings: string[]) {
  if (options.categoryId) {
    const category = await db.category.findFirst({ where: { id: options.categoryId }, select: { id: true } });
    if (!category) throw new Error("指定的目标分类不存在");
    return category.id;
  }
  const name = asStringArray(prepared.parsed.data.categories)[0];
  if (!name) return null;
  if (name.length > 80) throw new Error(`分类“${name.slice(0, 40)}”超过 80 个字符`);
  const slug = slugify(name);
  let category = await db.category.findFirst({ where: { OR: [{ slug }, { name }] } });
  if (!category && options.dryRun) {
    warnings.push(`将自动创建分类：${name}`);
    return null;
  }
  if (!category) category = await db.category.create({ data: { name, slug } });
  return category.id;
}

function postInput(prepared: PreparedPost, categoryId: string | null, tagIds: string[]): CreatePostInput {
  const { data, content } = prepared.parsed;
  const seoDescription = asString(data.seoDescription).trim();
  const seoTitle = asString(data.seoTitle).trim();
  const excerpt = asString(data.excerpt).trim();
  const status = data.status as CreatePostInput["status"];
  return {
    title: asString(data.title).trim(),
    slug: slugify(asString(data.slug).trim() || asString(data.title)),
    content,
    excerpt: excerpt || undefined,
    cover: asString(data.cover).trim() || null,
    status,
    publishedAt: asString(data.publishedAt) || null,
    scheduledAt: asString(data.scheduledAt) || null,
    visibility: data.visibility === "private" ? "private" : "public",
    sourceUrl: asString(data.sourceUrl).trim() || null,
    pinned: data.pinned === true || asString(data.pinned).toLowerCase() === "true",
    seoTitle: seoTitle || null,
    seoDescription: seoDescription || null,
    language: ["zh-CN", "zh-TW", "en", "ja"].includes(asString(data.language)) ? data.language as CreatePostInput["language"] : "zh-CN",
    categoryId,
    tagIds,
  };
}

async function findConflict(db: Db, slug: string, title: string) {
  return db.post.findFirst({ where: { deletedAt: null, OR: [{ slug }, { title }] }, select: { id: true, slug: true, title: true, status: true, authorId: true } });
}

async function availableSlug(db: Db, base: string, reserved: Set<string>) {
  let candidate = base;
  let suffix = 2;
  while (reserved.has(candidate) || await db.post.findFirst({ where: { slug: candidate }, select: { id: true } })) {
    candidate = `${base.slice(0, Math.max(1, 160 - String(suffix).length - 1))}-${suffix}`;
    suffix++;
    if (suffix > 10_000) throw new Error("无法生成可用 slug");
  }
  return candidate;
}

function baseResult(prepared: PreparedPost, dryRun: boolean): ExternalImportResult {
  return {
    key: prepared.source.key,
    file: prepared.source.fileName,
    sourceId: prepared.source.sourceId,
    ok: false,
    action: "failed",
    errors: [],
    warnings: [...prepared.warnings],
    status: dryRun ? undefined : "draft",
  };
}

async function processOne(db: Db, source: ExternalSourcePost, options: ExternalImportOptions, authorId: string, reservedSlugs: Set<string>, reservedTitles: Set<string>, actor?: ExternalImportActor): Promise<ExternalImportResult> {
  const prepared = preparePost(source, options);
  const result = baseResult(prepared, Boolean(options.dryRun));
  result.title = asString(prepared.parsed.data.title).trim() || undefined;
  try {
    const strategy = options.conflict || "skip";
    const slug = slugify(asString(prepared.parsed.data.slug).trim() || result.title || "post");
    const title = asString(prepared.parsed.data.title).trim();
    const preliminaryInput = postInput(prepared, options.categoryId || null, []);
    preliminaryInput.slug = slug;
    result.slug = slug;
    result.status = preliminaryInput.status;
    result.warnings.push(...validateParsed(prepared.parsed).warnings);
    const preliminaryErrors = validationErrors(prepared, preliminaryInput);
    if (preliminaryErrors.length) {
      result.errors.push(...preliminaryErrors);
      return result;
    }
    if (actor?.role === "editor" && ["published", "scheduled"].includes(preliminaryInput.status || "")) {
      result.errors.push("editor 请存为草稿或提交审核，由 admin 发布或定时发布");
      return result;
    }

    const plannedConflict = reservedSlugs.has(slug) || reservedTitles.has(title);
    const conflict = await findConflict(db, slug, title);
    if (strategy === "skip" && (conflict || plannedConflict)) {
      result.ok = true;
      result.action = "skipped";
      result.slug = conflict?.slug || slug;
      result.postId = conflict?.id;
      result.status = conflict?.status;
      result.warnings.push(`检测到 slug 或标题冲突${options.dryRun ? "，正式导入时将跳过" : "，已跳过"}`);
      return result;
    }
    if (actor?.role === "editor" && conflict && strategy === "overwrite" && conflict.authorId !== actor.id) {
      result.errors.push("只能覆盖自己创建的文章");
      return result;
    }

    let finalSlug = slug;
    if (strategy === "rename" && (conflict || plannedConflict)) {
      finalSlug = await availableSlug(db, slug, reservedSlugs);
      prepared.parsed.data.slug = finalSlug;
      result.warnings.push(`slug 冲突，将使用：${finalSlug}`);
    }
    const categoryId = await resolveCategory(db, prepared, options, result.warnings);
    const tagIds = await resolveTagIds(db, asStringArray(prepared.parsed.data.tags), Boolean(options.dryRun), result.warnings);
    const input = postInput(prepared, categoryId, tagIds);
    input.slug = finalSlug;
    result.slug = finalSlug;
    result.status = input.status;
    const errors = validationErrors(prepared, input);
    if (errors.length) {
      result.errors.push(...errors);
      return result;
    }

    if ((conflict || plannedConflict) && strategy === "overwrite") {
      result.action = "overwritten";
      result.postId = conflict?.id;
      if (!options.dryRun) {
        if (!conflict) throw new Error("覆盖目标已变化，请重试该条目");
        const updated = await updatePost(conflict.id, input as UpdatePostInput, actor, db);
        result.postId = updated.id;
        result.slug = updated.slug;
        result.status = updated.status;
      } else {
        result.warnings.push("预览：正式导入时将覆盖已有文章");
      }
    } else {
      result.action = "created";
      if (!options.dryRun) {
        const created = await createPost(input, authorId, actor, db);
        result.postId = created.id;
        result.slug = created.slug;
        result.status = created.status;
      }
    }

    reservedSlugs.add(result.slug || finalSlug);
    reservedTitles.add(title);
    if (!options.dryRun && tagIds.length) await syncTagCounts(tagIds, db);
    result.ok = true;
    return result;
  } catch (error) {
    result.errors.push(error instanceof Error ? error.message : "未知导入错误");
    return result;
  }
}

class ExternalBatchRejected extends Error {
  constructor(public results: ExternalImportResult[]) { super("外部导入批次未提交"); }
}

function summarize(results: ExternalImportResult[], dryRun: boolean): ExternalImportSummary {
  return {
    total: results.length,
    success: results.filter((result) => result.ok && result.action !== "skipped").length,
    created: results.filter((result) => result.ok && result.action === "created").length,
    overwritten: results.filter((result) => result.ok && result.action === "overwritten").length,
    skipped: results.filter((result) => result.action === "skipped").length,
    failed: results.filter((result) => !result.ok).length,
    dryRun,
    atomic: true,
  };
}

function rolledBack(results: ExternalImportResult[]): ExternalImportResult[] {
  return results.map((result) => result.ok && result.action !== "skipped"
    ? { ...result, ok: false, action: "failed", postId: undefined, errors: [...result.errors, "同批次存在失败项，事务已回滚，本文章未写入"] }
    : result);
}

async function runBatch(db: Db, posts: ExternalSourcePost[], options: ExternalImportOptions, authorId: string, actor?: ExternalImportActor, rejectOnFailure = false) {
  const results: ExternalImportResult[] = [];
  const reservedSlugs = new Set<string>();
  const reservedTitles = new Set<string>();
  for (const post of posts) {
    const result = await processOne(db, post, options, authorId, reservedSlugs, reservedTitles, actor);
    results.push(result);
    if (rejectOnFailure && !result.ok) throw new ExternalBatchRejected(results);
  }
  return results;
}

export async function importExternalPosts(posts: ExternalSourcePost[], options: ExternalImportOptions, authorId: string, actor?: ExternalImportActor): Promise<{ results: ExternalImportResult[]; summary: ExternalImportSummary }> {
  if (options.dryRun) {
    const results = await runBatch(prisma, posts, options, authorId, actor);
    return { results, summary: summarize(results, true) };
  }

  const preview = await runBatch(prisma, posts, { ...options, dryRun: true }, authorId, actor);
  if (preview.some((result) => !result.ok)) {
    const results = rolledBack(preview);
    return { results, summary: summarize(results, false) };
  }

  try {
    const results = await prisma.$transaction((tx) => runBatch(tx, posts, options, authorId, actor, true), { maxWait: 10_000, timeout: 120_000 });
    return { results, summary: summarize(results, false) };
  } catch (error) {
    if (error instanceof ExternalBatchRejected) {
      const attempted = new Map(error.results.map((result) => [result.key, result]));
      const results = rolledBack(preview.map((result) => attempted.get(result.key) || { ...result, errors: [...result.errors, "同批次前序条目失败，本条目未执行，事务已回滚"] }));
      return { results, summary: summarize(results, false) };
    }
    const results = rolledBack(preview.map((result) => ({ ...result, errors: [...result.errors, error instanceof Error ? `事务未提交：${error.message}` : "事务未提交"] })));
    return { results, summary: summarize(results, false) };
  }
}

