import { NextRequest } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { ApiError, getClientIp, getPagination, handleApi, listData, ok, paginationOf, readJson } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { assertCleanText, assertSameOrigin, enforceRateLimit, sanitizePlainText } from "@/lib/security";
import { getSetting } from "@/lib/settings";
import { commentSchema, parse } from "@/lib/validators";
import { assertPostReadable } from "@/lib/post-visibility";
import { evaluateCommentRules } from "@/lib/comment-rules";

const commentSubmissionSchema = commentSchema.extend({ status: z.enum(["approved", "pending"]).optional() });
const publicCommentSelect = { id: true, postId: true, parentId: true, nickname: true, website: true, content: true, status: true, createdAt: true } satisfies Prisma.CommentSelect;

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    const user = await getSession();
    const staff = Boolean(user && user.role !== "user");
    const params = request.nextUrl.searchParams;
    const { page, pageSize, skip, take } = getPagination(params, 20);
    const search = (params.get("search") || "").trim().slice(0, 100);
    const where: Prisma.CommentWhereInput = { deletedAt: null };
    const postId = params.get("postId");
    if (postId) {
      const post = await prisma.post.findFirst({
        where: { OR: [{ id: postId }, { slug: postId }], deletedAt: null },
        select: { id: true, status: true, deletedAt: true, publishedAt: true, unpublishAt: true, visibility: true },
      });
      if (!post) throw new ApiError(404, "文章不存在");
      await assertPostReadable(post, user);
      where.postId = post.id;
    }
    if (staff && params.get("status")) where.status = params.get("status")!;
    else if (!staff) where.status = "approved";
    if (search) where.OR = [{ content: { contains: search } }, { nickname: { contains: search } }, ...(staff ? [{ email: { contains: search } }] : [])];
    const orderBy = { createdAt: params.get("sort") === "oldest" ? "asc" as const : "desc" as const };
    const [items, total] = await Promise.all([
      staff
        ? prisma.comment.findMany({ where, include: { post: { select: { id: true, title: true, slug: true } } }, orderBy, skip, take })
        : prisma.comment.findMany({ where, select: publicCommentSelect, orderBy, skip, take }),
      prisma.comment.count({ where }),
    ]);
    return ok(listData(items), { requestId, pagination: paginationOf(page, pageSize, total), cache: user ? "none" : "public" });
  });
}

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    if (await getSetting("commentsEnabled") !== "true") throw new ApiError(403, "评论功能已关闭");
    const ip = getClientIp(request);
    await enforceRateLimit(`comment:${ip}`, 5, 10 * 60_000);
    const raw = parse(commentSubmissionSchema, await readJson(request));
    const user = await getSession();
    const staff = Boolean(user && user.role !== "user");
    const nickname = sanitizePlainText(raw.nickname, 40);
    const content = sanitizePlainText(raw.content, 2_000);
    assertCleanText(`${nickname} ${content}`);
    const post = await prisma.post.findFirst({
      where: { id: raw.postId, deletedAt: null },
      select: { id: true, status: true, deletedAt: true, publishedAt: true, unpublishAt: true, visibility: true, allowComments: true },
    });
    if (!post) throw new ApiError(404, "评论所属文章不存在");
    await assertPostReadable(post, user);
    if (!post.allowComments) throw new ApiError(403, "该文章已关闭评论");
    if (raw.parentId) {
      const parent = await prisma.comment.findFirst({ where: { id: raw.parentId, postId: post.id, status: "approved", deletedAt: null } });
      if (!parent) throw new ApiError(400, "回复的评论不存在或未通过审核");
    }
    const duplicate = await prisma.comment.findFirst({ where: { postId: post.id, email: raw.email, content, deletedAt: null, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } });
    if (duplicate) throw new ApiError(409, "相同内容已提交，请勿重复发送");
    // 评论安全策略：管理员/编辑不受规则限制，普通访客命中后按规则拒绝或强制待审核。
    let forcedPending = false;
    if (!staff) {
      const verdict = await evaluateCommentRules(`${nickname} ${content}`);
      if (verdict.action === "reject") throw new ApiError(400, `评论包含不符合规范的内容，已被安全策略拦截：${verdict.ruleName}`);
      if (verdict.action === "pending") forcedPending = true;
    }
    const autoApprove = await getSetting("commentApproval") === "false";
    const status = forcedPending ? "pending" : raw.status === "approved" && (staff || autoApprove) ? "approved" : autoApprove ? "approved" : "pending";
    const comment = await prisma.comment.create({ data: { postId: post.id, parentId: raw.parentId || null, nickname, email: raw.email, website: raw.website || null, content, status, ip, userAgent: request.headers.get("user-agent")?.slice(0, 500) || null } });
    await writeAudit({ action: "comment.create", targetType: "Comment", targetId: comment.id, detail: { postId: post.id, status, parentId: raw.parentId }, user, request });
    if (staff) return ok(comment, { status: 201, requestId });
    return ok({ id: comment.id, postId: comment.postId, parentId: comment.parentId, nickname: comment.nickname, website: comment.website, content: comment.content, status: comment.status, createdAt: comment.createdAt }, { status: 201, requestId });
  });
}
