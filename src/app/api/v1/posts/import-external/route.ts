import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import {
  ExternalImportParseError,
  MAX_EXTERNAL_IMPORT_FILES,
  MAX_EXTERNAL_IMPORT_FILE_SIZE,
  MAX_EXTERNAL_IMPORT_POSTS,
  MAX_EXTERNAL_IMPORT_TOTAL_SIZE,
  parseExternalFile,
  type ExternalFileParseResult,
  type ExternalSourceSelection,
} from "@/lib/external-import-parser";
import {
  defaultExternalFieldMapping,
  importExternalPosts,
  type ExternalFieldMapping,
  type ExternalImportOptions,
} from "@/lib/external-import";
import type { ConflictStrategy } from "@/lib/md-import";
import { assertSameOrigin } from "@/lib/security";

export const runtime = "nodejs";

const mappingValues: { [K in keyof ExternalFieldMapping]: readonly ExternalFieldMapping[K][] } = {
  title: ["source", "filename"],
  slug: ["source", "title", "filename"],
  excerpt: ["source", "generated"],
  content: ["auto", "html", "mobiledoc", "lexical", "plaintext"],
  status: ["source", "draft", "published"],
  publishedAt: ["source", "now"],
  tags: ["source", "ignore"],
  categories: ["source", "ignore"],
  cover: ["source", "ignore"],
};

function readFieldMapping(form: FormData): Partial<ExternalFieldMapping> {
  const raw = String(form.get("fieldMapping") || "").trim();
  if (!raw) return {};
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new ApiError(400, "fieldMapping 必须是有效的 JSON 对象"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(400, "fieldMapping 必须是 JSON 对象");
  const mapping: Partial<ExternalFieldMapping> = {};
  for (const [key, option] of Object.entries(value)) {
    if (!(key in mappingValues)) throw new ApiError(400, `不支持的字段映射项：${key}`);
    const field = key as keyof ExternalFieldMapping;
    const allowed = mappingValues[field] as readonly string[];
    if (typeof option !== "string" || !allowed.includes(option)) throw new ApiError(400, `字段映射 ${key} 的选项无效`);
    Object.assign(mapping, { [field]: option });
  }
  return mapping;
}

function readConflict(form: FormData): ConflictStrategy {
  const value = String(form.get("conflict") || "skip");
  if (!(["skip", "rename", "overwrite"] as string[]).includes(value)) throw new ApiError(400, "conflict 仅支持 skip、rename、overwrite");
  return value as ConflictStrategy;
}

function readSource(form: FormData): ExternalSourceSelection {
  const value = String(form.get("source") || "auto");
  if (!(["auto", "wordpress", "hexo", "ghost"] as string[]).includes(value)) throw new ApiError(400, "不支持的导入来源");
  return value as ExternalSourceSelection;
}

function readItemKeys(form: FormData): Set<string> | null {
  const raw = String(form.get("itemKeys") || "").trim();
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.some((entry) => typeof entry !== "string")) throw new Error();
    const keys = parsed.map((entry) => entry.slice(0, 500)).filter(Boolean);
    if (keys.length > MAX_EXTERNAL_IMPORT_POSTS) throw new Error();
    return new Set(keys);
  } catch {
    throw new ApiError(400, "itemKeys 必须是字符串数组 JSON");
  }
}

function readOptions(form: FormData): ExternalImportOptions {
  const fieldMapping = readFieldMapping(form);
  if (form.get("publish") === "true" && fieldMapping.status === undefined) fieldMapping.status = "published";
  const appendTags = String(form.get("appendTags") || form.get("appendTagIds") || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (appendTags.length > 30 || appendTags.some((entry) => entry.length > 80)) throw new ApiError(400, "追加标签最多 30 个，且单个不能超过 80 个字符");
  const categoryId = String(form.get("categoryId") || "").trim() || null;
  if (categoryId && categoryId.length > 100) throw new ApiError(400, "categoryId 无效");
  return {
    dryRun: form.get("dryRun") === "true",
    conflict: readConflict(form),
    categoryId,
    appendTags,
    fieldMapping: { ...defaultExternalFieldMapping, ...fieldMapping },
  };
}

function safeFileName(name: string, index: number) {
  const cleaned = name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);
  return cleaned || `import-${index + 1}`;
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_EXTERNAL_IMPORT_TOTAL_SIZE + 1024 * 1024) throw new ApiError(413, "上传内容超过总大小限制");
    const form = await request.formData();
    const files = form.getAll("files").filter((entry): entry is File => typeof entry === "object" && entry !== null && typeof (entry as File).text === "function");
    if (!files.length) throw new ApiError(400, "请选择至少一个 WordPress、Hexo 或 Ghost 导出文件");
    if (files.length > MAX_EXTERNAL_IMPORT_FILES) throw new ApiError(400, `单次最多上传 ${MAX_EXTERNAL_IMPORT_FILES} 个文件`);
    let totalSize = 0;
    for (const file of files) {
      if (!file.size) throw new ApiError(400, `${file.name || "文件"} 是空文件`);
      if (file.size > MAX_EXTERNAL_IMPORT_FILE_SIZE) throw new ApiError(400, `${file.name} 超过 ${MAX_EXTERNAL_IMPORT_FILE_SIZE / 1024 / 1024}MB 单文件上限`);
      totalSize += file.size;
      if (totalSize > MAX_EXTERNAL_IMPORT_TOTAL_SIZE) throw new ApiError(413, `单次上传总大小不能超过 ${MAX_EXTERNAL_IMPORT_TOTAL_SIZE / 1024 / 1024}MB`);
    }

    const source = readSource(form);
    const options = readOptions(form);
    const selectedKeys = readItemKeys(form);
    const parsedFiles: ExternalFileParseResult[] = [];
    try {
      for (const [index, file] of files.entries()) {
        const fileName = safeFileName(file.name, index);
        const parsed = parseExternalFile(fileName, await file.text(), source);
        for (const post of parsed.posts) post.key = `${index}:${post.key}`;
        parsedFiles.push(parsed);
      }
    } catch (error) {
      if (error instanceof ExternalImportParseError) throw new ApiError(400, error.message);
      throw error;
    }
    const allPosts = parsedFiles.flatMap((file) => file.posts);
    if (!allPosts.length) throw new ApiError(400, "文件中没有可导入的文章（WordPress 页面、附件和菜单不会导入）");
    if (allPosts.length > MAX_EXTERNAL_IMPORT_POSTS) throw new ApiError(400, `单次最多导入 ${MAX_EXTERNAL_IMPORT_POSTS} 篇文章`);
    const posts = selectedKeys ? allPosts.filter((post) => selectedKeys.has(post.key)) : allPosts;
    if (!posts.length) throw new ApiError(400, "没有找到指定的重试条目，请重新预览");
    if (selectedKeys && posts.length !== selectedKeys.size) throw new ApiError(400, "部分重试条目已变化，请重新预览");

    const { results, summary } = await importExternalPosts(posts, options, user.id, user);
    await writeAudit({
      action: options.dryRun ? "post.import.external.preview" : "post.import.external",
      targetType: "Post",
      detail: {
        summary,
        source,
        files: parsedFiles.map((file) => ({ name: file.fileName, format: file.format, posts: file.posts.length })),
        results: results.map((result) => ({ key: result.key, file: result.file, action: result.action, ok: result.ok })),
      },
      user,
      request,
    });
    return ok({
      results,
      summary,
      dryRun: Boolean(options.dryRun),
      atomic: true as const,
      fieldMapping: { ...defaultExternalFieldMapping, ...options.fieldMapping },
      files: parsedFiles.map((file) => ({ name: file.fileName, format: file.format, count: file.posts.length, warnings: file.warnings })),
    }, { requestId });
  });
}
