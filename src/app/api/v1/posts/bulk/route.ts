import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { syncTagCounts } from "@/lib/posts";
import { assertSameOrigin } from "@/lib/security";
import { bulkSchema, parse } from "@/lib/validators";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const input = parse(bulkSchema, await readJson(request));
    if (!input.action) throw new ApiError(400, "请指定批量操作");
    if (user.role !== "admin" && input.action !== "delete") throw new ApiError(403, "批量发布、撤回和置顶仅 admin 可执行");
    const results: Array<{ id: string; ok: boolean; message: string; retryable: boolean }> = [];
    const changedTagIds: string[] = [];
    for (const id of [...new Set(input.ids)]) {
      try {
        const post = await prisma.post.findFirst({ where: { id, deletedAt: null }, include: { tags: { select: { tagId: true } } } });
        if (!post) throw new ApiError(404, "文章不存在或已在回收站");
        if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "不能操作其他作者的文章");
        if (user.role === "editor" && post.status === "published") throw new ApiError(403, "已发布文章需 admin 处理");
        const values: Prisma.PostUpdateManyMutationInput = input.action === "publish"
          ? { status: "published", publishedAt: new Date(), reviewStatus: "approved", reviewedAt: new Date(), reviewedById: user.id }
          : input.action === "draft" ? { status: "withdrawn", scheduledAt: null }
            : input.action === "pin" ? { pinned: true } : input.action === "unpin" ? { pinned: false }
              : { deletedAt: new Date(), status: "withdrawn" };
        const updated = await prisma.post.updateMany({ where: { id, deletedAt: null, ...(user.role === "editor" ? { authorId: user.id, status: { not: "published" } } : {}) }, data: values });
        if (!updated.count) throw new ApiError(409, "文章状态已变化，请刷新后重试");
        changedTagIds.push(...post.tags.map((tag) => tag.tagId));
        results.push({ id, ok: true, message: "操作成功", retryable: false });
      } catch (error) {
        results.push({ id, ok: false, message: error instanceof Error ? error.message : "未知错误", retryable: !(error instanceof ApiError) || error.status >= 500 || error.status === 409 });
      }
    }
    if (input.action === "delete") await syncTagCounts(changedTagIds);
    const succeeded = results.filter((item) => item.ok).length;
    const failed = results.length - succeeded;
    await writeAudit({ action: `post.bulk.${input.action}`, targetType: "Post", detail: { ids: input.ids, succeeded, failed, results }, user, request });
    return ok({ affected: succeeded, succeeded, failed, results, message: failed ? `成功 ${succeeded} 篇，失败 ${failed} 篇；失败项可刷新后单独重试` : `已成功处理 ${succeeded} 篇文章` }, { requestId });
  });
}
