import { NextRequest } from "next/server";
import { ApiError, getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";
import { delegateFor, normalizeResourceData, resourceConfig, selectedFields } from "@/lib/resources";
import { idSchema, parse } from "@/lib/validators";
import { prisma } from "@/lib/db";

type Context = { params: Promise<{ resource: string }> };

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    await requireRole("editor");
    const config = resourceConfig((await context.params).resource);
    if (["subscribers", "notifications", "series", "redirects", "reports", "tasks"].includes(config.name)) await requireRole("admin");
    const model = delegateFor(config);
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 20);
    const where: Record<string, unknown> = config.softDelete ? { deletedAt: null } : {};
    const search = (params.get("search") || "").trim().slice(0, 100);
    if (search) where.OR = config.search.map((field) => ({ [field]: { contains: search } }));
    if (params.get("status") && config.name !== "notifications") where[config.name === "recommendations" ? "enabled" : "status"] = config.name === "recommendations" ? params.get("status") === "true" : params.get("status");
    if (config.name === "notifications" && (params.get("read") === "read" || params.get("read") === "unread")) where.readAt = params.get("read") === "read" ? { not: null } : null;
    const fields = selectedFields(config, false);
    const select = fields ? Object.fromEntries(fields.map((field) => [field, true])) : undefined;
    const orderBy = params.get("sort") === "latest" || ["subscribers", "notifications", "redirects", "reports", "tasks"].includes(config.name) ? { createdAt: "desc" } : config.name === "timeline" ? [{ date: "desc" }, { sort: "asc" }] : [{ sort: "asc" }, { createdAt: "desc" }];
    const [items, total] = await Promise.all([model.findMany({ where, select, orderBy, skip, take }), model.count({ where })]);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total) });
  });
}

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const config = resourceConfig((await context.params).resource);
    if (["subscribers", "notifications", "series", "redirects", "reports", "tasks"].includes(config.name)) await requireRole("admin");
    const data = await normalizeResourceData(config, await readJson(request));
    const item = await delegateFor(config).create({ data });
    await writeAudit({ action: `${config.name}.create`, targetType: config.delegate, targetId: item.id, detail: data, user, request });
    return ok(item, { status: 201, requestId });
  });
}

export async function PATCH(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const config = resourceConfig((await context.params).resource);
    if (["subscribers", "notifications", "series", "redirects", "reports", "tasks"].includes(config.name)) await requireRole("admin");
    const body = await readJson(request);
    const { id } = parse(idSchema, body);
    const model = delegateFor(config);
    const existing = await model.findFirst({ where: { id, ...(config.softDelete ? { deletedAt: null } : {}) } });
    if (!existing) throw new ApiError(404, "记录不存在");
    const data = await normalizeResourceData(config, body, true);
    delete data.id;
    const item = await model.update({ where: { id }, data });
    await writeAudit({ action: `${config.name}.update`, targetType: config.delegate, targetId: id, detail: data, user, request });
    return ok(item, { requestId });
  });
}

export async function DELETE(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const config = resourceConfig((await context.params).resource);
    if (["subscribers", "notifications", "series", "redirects", "reports", "tasks"].includes(config.name)) await requireRole("admin");
    const { id } = parse(idSchema, await readJson(request));
    if (config.name === "series") {
      const count = await prisma.post.count({ where: { seriesId: id, deletedAt: null } });
      if (count) throw new ApiError(409, `该系列仍包含 ${count} 篇文章，请先在文章中迁移到其他系列或取消所属系列`);
    }
    const model = delegateFor(config);
    const existing = await model.findFirst({ where: { id, ...(config.softDelete ? { deletedAt: null } : {}) } });
    if (!existing) throw new ApiError(404, "记录不存在");
    if (config.softDelete) await model.update({ where: { id }, data: { deletedAt: new Date() } });
    else await model.delete({ where: { id } });
    await writeAudit({ action: `${config.name}.delete`, targetType: config.delegate, targetId: id, detail: { soft: Boolean(config.softDelete) }, user, request });
    return ok({ id, deleted: true }, { requestId });
  });
}
