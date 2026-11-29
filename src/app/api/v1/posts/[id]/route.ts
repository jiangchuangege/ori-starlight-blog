import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { getSession, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost, syncTagCounts, updatePost } from "@/lib/posts";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { parse, postPatchSchema } from "@/lib/validators";
import { hasPostAccess } from "@/lib/post-access";
import { runDuePostTasks } from "@/lib/scheduler";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    await runDuePostTasks();
    const post = await findPost((await context.params).id);
    const user = await getSession();
    const staff = user && (user.role === "admin" || user.role === "editor" && post.authorId === user.id);
    if (!staff && (post.status !== "published" || !post.publishedAt || post.publishedAt > new Date() || (post.unpublishAt && post.unpublishAt <= new Date()))) throw new ApiError(404, "文章不存在");
    if (!staff && post.visibility === "private") throw new ApiError(404, "文章不存在");
    if (!staff && post.visibility === "login" && !user) throw new ApiError(401, "请先登录后阅读本文");
    if (!staff && post.visibility === "password" && !await hasPostAccess(post.id)) return ok({ ...post, content: "", accessRequired: true }, { requestId, cache: "none" });
    return ok(post, { requestId, cache: "none" });
  });
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const { id } = await context.params;
    const input = parse(postPatchSchema, await readJson(request));
    const post = await updatePost(id, input, user);
    await writeAudit({ action: input.autosave ? "post.autosave" : "post.update", targetType: "Post", targetId: post.id, detail: { title: post.title, status: post.status, version: post.version, visibility: post.visibility, reviewStatus: post.reviewStatus }, user, request });
    return ok(post, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const post = await findPost((await context.params).id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能删除自己创建的文章");
    if (user.role !== "admin" && post.status === "published") throw new ApiError(403, "已发布文章需由 admin 撤回或删除");
    await prisma.post.update({ where: { id: post.id }, data: { deletedAt: new Date(), status: "withdrawn" } });
    await syncTagCounts(post.tags.map((entry) => entry.tagId));
    await writeAudit({ action: "post.delete", targetType: "Post", targetId: post.id, detail: { title: post.title, soft: true }, user, request });
    return ok({ id: post.id, deleted: true }, { requestId });
  });
}
