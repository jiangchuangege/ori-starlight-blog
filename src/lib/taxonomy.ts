import type { NextRequest } from "next/server";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf, readJson } from "./api";
import { requireRole } from "./auth";
import { prisma } from "./db";
import { writeAudit } from "./audit";
import { assertSameOrigin } from "./security";
import { slugify } from "./utils";
import { parse, taxonomySchema } from "./validators";

type Kind = "tags" | "categories";
type Context = { params: Promise<{ id: string }> };
const targetType = (kind: Kind) => kind === "tags" ? "Tag" : "Category";

export function taxonomyCollection(kind: Kind) {
  return {
    GET: (request: NextRequest) => handleApi(request, async (requestId) => {
      const { page, pageSize, skip, take } = getPagination(request.nextUrl.searchParams, 20);
      const search = (request.nextUrl.searchParams.get("search") || "").trim().slice(0, 100);
      const where = search ? { OR: [{ name: { contains: search } }, { slug: { contains: search } }, { description: { contains: search } }] } : {};
      const orderBy = request.nextUrl.searchParams.get("sort") === "latest" ? { createdAt: "desc" as const } : [{ sort: "asc" as const }, { createdAt: "desc" as const }];
      const [items, total] = (kind === "tags"
        ? await Promise.all([prisma.tag.findMany({ where, orderBy: request.nextUrl.searchParams.get("sort") === "latest" ? { createdAt: "desc" } : [{ count: "desc" }, { sort: "asc" }], skip, take }), prisma.tag.count({ where })])
        : await Promise.all([prisma.category.findMany({ where, include: { parent: { select: { id: true, name: true, slug: true } }, _count: { select: { posts: true } } }, orderBy, skip, take }), prisma.category.count({ where })])) as [unknown[], number];
      return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total), cache: "public" });
    }),
    POST: (request: NextRequest) => handleApi(request, async (requestId) => {
      assertSameOrigin(request);
      const user = await requireRole("editor");
      const input = parse(taxonomySchema, await readJson(request));
      const data = { name: input.name, slug: slugify(input.slug || input.name), description: input.description || "", sort: input.sort || 0, seoAlias: input.seoAlias || null };
      const item = kind === "tags" ? await prisma.tag.create({ data }) : await prisma.category.create({ data: { ...data, parentId: input.parentId || null } });
      await writeAudit({ action: `${targetType(kind).toLowerCase()}.create`, targetType: targetType(kind), targetId: item.id, detail: { name: item.name }, user, request });
      return ok(item, { status: 201, requestId });
    }),
  };
}

export function taxonomyItem(kind: Kind) {
  return {
    GET: (request: NextRequest, context: Context) => handleApi(request, async (requestId) => {
      const id = (await context.params).id;
      const item = kind === "tags" ? await prisma.tag.findUnique({ where: { id } }) : await prisma.category.findUnique({ where: { id }, include: { parent: true, _count: { select: { posts: true } } } });
      if (!item) throw new ApiError(404, "记录不存在");
      return ok(item, { requestId, cache: "public" });
    }),
    PATCH: (request: NextRequest, context: Context) => handleApi(request, async (requestId) => {
      assertSameOrigin(request);
      const user = await requireRole("editor");
      const id = (await context.params).id;
      const input = parse(taxonomySchema.partial(), await readJson(request));
      const data = { ...(input.name !== undefined ? { name: input.name } : {}), ...(input.slug !== undefined ? { slug: slugify(input.slug) } : {}), ...(input.description !== undefined ? { description: input.description } : {}), ...(input.sort !== undefined ? { sort: input.sort } : {}), ...(input.seoAlias !== undefined ? { seoAlias: input.seoAlias || null } : {}) };
      if (kind === "categories" && input.parentId === id) throw new ApiError(400, "分类不能将自身设为父级");
      const item = kind === "tags" ? await prisma.tag.update({ where: { id }, data }) : await prisma.category.update({ where: { id }, data: { ...data, ...(input.parentId !== undefined ? { parentId: input.parentId || null } : {}) } });
      await writeAudit({ action: `${targetType(kind).toLowerCase()}.update`, targetType: targetType(kind), targetId: item.id, detail: data, user, request });
      return ok(item, { requestId });
    }),
    DELETE: (request: NextRequest, context: Context) => handleApi(request, async (requestId) => {
      assertSameOrigin(request);
      const user = await requireRole("editor");
      const id = (await context.params).id;
      const item = kind === "tags" ? await prisma.tag.delete({ where: { id } }) : await prisma.category.delete({ where: { id } });
      await writeAudit({ action: `${targetType(kind).toLowerCase()}.delete`, targetType: targetType(kind), targetId: item.id, detail: { name: item.name }, user, request });
      return ok({ id, deleted: true }, { requestId });
    }),
  };
}
