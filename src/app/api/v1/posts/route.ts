import { NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { getSession, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createPost, postListInclude, syncTagCounts } from "@/lib/posts";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { parse, postSchema } from "@/lib/validators";
import { runDuePostTasks } from "@/lib/scheduler";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    await runDuePostTasks();
    const user = await getSession();
    const staff = user && user.role !== "user";
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 12);
    const search = (params.get("search") || params.get("q") || "").trim().slice(0, 100);
    const trash = Boolean(staff && params.get("status") === "trash");
    const where: Prisma.PostWhereInput = { deletedAt: trash ? { not: null } : null };
    if (!staff) {
      where.status = "published";
      where.publishedAt = { lte: new Date() };
      where.AND = [{ OR: [{ unpublishAt: null }, { unpublishAt: { gt: new Date() } }] }];
      where.visibility = user ? { in: ["public", "password", "login"] } : { in: ["public", "password"] };
    } else if (!trash && params.get("status") && params.get("status") !== "all") where.status = params.get("status")!;
    if (user?.role === "editor") where.authorId = user.id;
    const and: Prisma.PostWhereInput[] = [];
    if (search) and.push({ OR: [{ title: { contains: search } }, { excerpt: { contains: search } }, { content: { contains: search } }] });
    const categoryId = params.get("categoryId");
    if (categoryId) where.categoryId = categoryId;
    if (params.get("category")) where.category = { slug: params.get("category")! };
    if (params.get("tag")) where.tags = { some: { tag: { slug: params.get("tag")! } } };
    if (params.get("authorId") && user) where.authorId = params.get("authorId")!;
    if (and.length) where.AND = [...(where.AND as Prisma.PostWhereInput[] || []), ...and];
    const sort = params.get("sort");
    const orderBy: Prisma.PostOrderByWithRelationInput[] = sort === "popular" ? [{ views: "desc" }, { publishedAt: "desc" }] : sort === "oldest" ? [{ publishedAt: "asc" }] : sort === "latest" ? [{ updatedAt: "desc" }] : [{ pinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }];
    const [items, total] = await Promise.all([
      prisma.post.findMany({ where, omit: { content: true }, include: postListInclude, orderBy, skip, take }),
      prisma.post.count({ where }),
    ]);
    const safeItems = staff ? items : items.map((post) => post.visibility === "password" ? { ...post, content: "", accessRequired: true } : post);
    return ok(listData(safeItems), { requestId, pagination: paginationOf(page, pageSize, total), cache: "none" });
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const input = parse(postSchema, await readJson(request));
    const post = await createPost(input, user.id, user);
    if (input.tagIds) await syncTagCounts(input.tagIds);
    await writeAudit({ action: "post.create", targetType: "Post", targetId: post.id, detail: { title: post.title, status: post.status, visibility: post.visibility, reviewStatus: post.reviewStatus }, user, request });
    return ok(post, { status: 201, requestId });
  });
}
