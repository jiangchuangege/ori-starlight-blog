import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost, updatePost } from "@/lib/posts";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";

type Context = { params: Promise<{ id: string; versionId: string }> };
export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const { id, versionId } = await context.params;
    const post = await findPost(id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能恢复自己文章的历史版本");
    const version = await prisma.postVersion.findFirst({ where: { id: versionId, postId: post.id } });
    if (!version) throw new ApiError(404, "历史版本不存在");
    const updated = await updatePost(post.id, { title: version.title, content: version.content, excerpt: version.excerpt, version: post.version }, user);
    await writeAudit({ action: "post.version.restore", targetType: "Post", targetId: post.id, detail: { fromVersion: version.version, toVersion: updated.version }, user, request });
    return ok(updated, { requestId });
  });
}
