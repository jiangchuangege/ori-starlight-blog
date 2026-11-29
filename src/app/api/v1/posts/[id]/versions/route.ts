import { NextRequest } from "next/server";
import { ApiError, handleApi, listData, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findPost } from "@/lib/posts";

type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    const user = await requireRole("editor");
    const post = await findPost((await context.params).id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能查看自己文章的历史版本");
    const items = await prisma.postVersion.findMany({ where: { postId: post.id }, orderBy: { version: "desc" }, take: 100 });
    return ok(listData(items), { requestId });
  });
}
