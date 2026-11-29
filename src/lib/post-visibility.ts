import "server-only";
import type { SessionUser } from "./auth";
import { ApiError } from "./api";
import { hasPostAccess } from "./post-access";

export async function assertPostReadable(post: { id: string; status: string; deletedAt: Date | null; publishedAt: Date | null; unpublishAt: Date | null; visibility: string }, user: SessionUser | null) {
  if (user && user.role !== "user") return;
  const now = new Date();
  if (post.deletedAt || post.status !== "published" || !post.publishedAt || post.publishedAt > now || post.unpublishAt && post.unpublishAt <= now || post.visibility === "private") throw new ApiError(404, "文章不存在");
  if (post.visibility === "login" && !user) throw new ApiError(401, "请先登录后查看此内容");
  if (post.visibility === "password" && !await hasPostAccess(post.id)) throw new ApiError(403, "请先输入文章访问密码");
}
