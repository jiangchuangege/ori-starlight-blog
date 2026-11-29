import { NextRequest } from "next/server";
import { ApiError, getClientIp, getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertCleanText, assertSameOrigin, enforceRateLimit } from "@/lib/security";
import { delegateFor, normalizeResourceData, publicSelection, resourceConfig } from "@/lib/resources";
import { getSetting } from "@/lib/settings";

type Context = { params: Promise<{ resource: string }> };

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    const config = resourceConfig((await context.params).resource);
    if (!config.publicSelect?.length || !config.publicWhere && config.name === "subscribers") throw new ApiError(404, "公开资源不存在");
    if (config.name === "messages" && await getSetting("messagesEnabled") !== "true") throw new ApiError(403, "留言板已关闭");
    const model = delegateFor(config);
    const { page, pageSize, skip, take } = getPagination(request.nextUrl.searchParams, 20);
    const where = { ...(config.publicWhere || {}) };
    if (config.name === "albums" && request.nextUrl.searchParams.get("slug")) where.slug = request.nextUrl.searchParams.get("slug");
    if (config.name === "photos" && request.nextUrl.searchParams.get("albumId")) where.albumId = request.nextUrl.searchParams.get("albumId");
    if (config.name === "library" && request.nextUrl.searchParams.get("kind")) where.kind = request.nextUrl.searchParams.get("kind");
    const orderBy = ["messages", "notifications", "redirects"].includes(config.name) ? { createdAt: "desc" } : config.name === "timeline" ? [{ date: "desc" }, { sort: "asc" }] : [{ sort: "asc" }, { createdAt: "desc" }];
    const [rows, total] = await Promise.all([model.findMany({ where, select: Object.fromEntries(config.publicSelect!.map((field) => [field, true])), orderBy, skip, take }), model.count({ where })]);
    return ok(listData(rows.map((row) => publicSelection(row, config.publicSelect!))), { requestId, pagination: paginationOf(page, pageSize, total), cache: "public" });
  });
}

export async function POST(request: NextRequest, context: Context) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const config = resourceConfig((await context.params).resource);
    if (!config.publicCreate) throw new ApiError(405, "此资源不接受公开提交");
    if (config.name === "messages" && await getSetting("messagesEnabled") !== "true") throw new ApiError(403, "留言板已关闭");
    if (config.name === "subscribers" && await getSetting("subscribeEnabled") !== "true") throw new ApiError(403, "订阅功能已关闭");
    if (config.name === "friend-links" && await getSetting("friendLinksEnabled") !== "true") throw new ApiError(403, "友链申请已关闭");
    await enforceRateLimit(`public:${config.name}:${getClientIp(request)}`, config.name === "subscribers" ? 10 : 5, 10 * 60_000);
    const data = await normalizeResourceData(config, await readJson(request), false, true);
    if (config.name === "messages") data.ip = getClientIp(request);
    assertCleanText(JSON.stringify(data));
    if (config.name === "messages" && typeof data.parentId === "string") {
      const parent = await prisma.guestMessage.findFirst({ where: { id: data.parentId, status: "approved", deletedAt: null } });
      if (!parent) throw new ApiError(400, "回复的留言不存在");
    }
    if (config.name === "subscribers") {
      const email = String(data.email);
      const existing = await prisma.subscriber.findUnique({ where: { email } });
      if (existing) {
        if (existing.status === "unsubscribed") await prisma.subscriber.update({ where: { id: existing.id }, data: { status: "pending" } });
        await writeAudit({ action: "subscriber.reapply", targetType: "Subscriber", targetId: existing.id, request });
        return ok({ accepted: true }, { requestId });
      }
    }
    const item = await delegateFor(config).create({ data });
    await writeAudit({ action: `${config.name}.public.create`, targetType: config.delegate, targetId: item.id, detail: { status: data.status }, request });
    return ok({ accepted: true, id: item.id, status: data.status }, { status: 201, requestId });
  });
}
