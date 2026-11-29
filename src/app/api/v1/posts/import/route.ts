import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/security";
import { writeAudit } from "@/lib/audit";
import {
  importMarkdownBatch, MAX_IMPORT_FILES, MAX_IMPORT_FILE_SIZE, MAX_IMPORT_TOTAL_SIZE, parseFrontmatter,
  type ConflictStrategy, type ImportResult,
} from "@/lib/md-import";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_IMPORT_TOTAL_SIZE + 1024 * 1024) throw new ApiError(413, "上传内容超过总大小限制");
    const form = await request.formData();
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (!files.length) throw new ApiError(400, "请选择至少一个 .md 文件");
    if (files.length > MAX_IMPORT_FILES) throw new ApiError(400, `单次最多导入 ${MAX_IMPORT_FILES} 个文件`);

    const publish = form.get("publish") === "true";
    const dryRun = form.get("dryRun") === "true";
    const scheduledAt = String(form.get("scheduledAt") || "").trim() || null;
    const conflict = (["skip", "rename", "overwrite"].includes(String(form.get("conflict") || "")) ? String(form.get("conflict")) : "skip") as ConflictStrategy;
    const categoryId = form.get("categoryId") ? String(form.get("categoryId")) : null;
    const appendTagIds = String(form.get("appendTagIds") || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (appendTagIds.length > 30 || appendTagIds.some((name) => name.length > 80)) throw new ApiError(400, "追加标签最多 30 个，单个标签不能超过 80 个字符");

    const parsed = [];
    let totalSize = 0;
    for (const file of files) {
      totalSize += file.size;
      if (totalSize > MAX_IMPORT_TOTAL_SIZE) throw new ApiError(413, "单次上传总大小不能超过 20MB");
      if (!file.name.toLowerCase().endsWith(".md") && !file.name.toLowerCase().endsWith(".markdown")) {
        throw new ApiError(400, `${file.name} 不是 .md / .markdown 文件`);
      }
      if (file.size > MAX_IMPORT_FILE_SIZE) {
        throw new ApiError(400, `${file.name} 超过 ${Math.round(MAX_IMPORT_FILE_SIZE / 1024 / 1024)}MB 上限`);
      }
      const text = await file.text();
      const { data, content } = parseFrontmatter(text);
      parsed.push({ fileName: file.name, raw: text, data, content });
    }

    const results: ImportResult[] = await importMarkdownBatch(parsed, { publish, scheduledAt, dryRun, conflict, categoryId, appendTagIds }, user);
    const summary = {
      total: results.length,
      success: results.filter((r) => r.ok && r.action !== "skipped").length,
      skipped: results.filter((r) => r.action === "skipped").length,
      failed: results.filter((r) => !r.ok).length,
    };
    await writeAudit({
      action: dryRun ? "post.import.preview" : "post.import", targetType: "Post",
      detail: { summary, dryRun, atomic: true, scheduledAt, files: results.map((r) => ({ file: r.file, action: r.action, ok: r.ok })) },
      user, request,
    });
    return ok({ results, summary, dryRun, atomic: true as const }, { requestId });
  });
}
