import { z } from "zod";
import { prisma } from "./db";
import { ApiError } from "./api";
import { randomToken, slugify } from "./utils";
import { sanitizePlainText } from "./security";

export const resourceNames = ["friend-links", "messages", "albums", "photos", "timeline", "projects", "library", "recommendations", "subscribers", "notifications", "series", "redirects", "reports", "tasks", "comment-policy"] as const;
export type ResourceName = typeof resourceNames[number];
type Row = Record<string, unknown> & { id: string };
type Delegate = {
  findMany(args: Record<string, unknown>): Promise<Row[]>;
  count(args: Record<string, unknown>): Promise<number>;
  findFirst(args: Record<string, unknown>): Promise<Row | null>;
  create(args: { data: Record<string, unknown> }): Promise<Row>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<Row>;
  delete(args: { where: { id: string } }): Promise<Row>;
};
type Config = {
  delegate: "friendLink" | "guestMessage" | "album" | "photo" | "timelineEvent" | "project" | "libraryItem" | "recommendation" | "subscriber" | "notification" | "series" | "postRedirect" | "report" | "taskRun" | "commentRule";
  schema: z.ZodObject;
  search: string[];
  publicSelect?: string[];
  adminSelect?: string[];
  publicWhere?: Record<string, unknown>;
  publicCreate?: boolean;
  softDelete?: boolean;
};

const text = (max = 500) => z.string().trim().min(1).max(max);
const optionalText = (max = 2000) => z.string().trim().max(max).nullable().optional();
const url = z.string().trim().url().max(2000);
const mediaUrl = z.string().trim().max(2000).refine((value) => !value || value.startsWith("/") || /^https?:\/\//.test(value), "必须是站内路径或 HTTP(S) 地址");
const email = z.string().trim().toLowerCase().email().max(254);
const sort = z.number().int().min(-10000).max(10000).optional();
const status = z.enum(["pending", "approved", "rejected"]).optional();
const jsonArray = z.string().max(20_000).refine((value) => { try { return Array.isArray(JSON.parse(value)); } catch { return false; } }, "必须是 JSON 数组").optional();

const configs: Record<ResourceName, Config> = {
  "friend-links": {
    delegate: "friendLink", search: ["name", "url", "description", "email"], publicCreate: true,
    schema: z.object({ name: text(100), url, avatar: mediaUrl.nullable().optional(), description: z.string().trim().max(1000).optional(), category: z.string().trim().min(1).max(60).optional(), status, sort, email: email.nullable().optional() }),
    publicSelect: ["id", "name", "url", "avatar", "description", "category", "sort", "createdAt"], publicWhere: { status: "approved" },
  },
  messages: {
    delegate: "guestMessage", search: ["nickname", "email", "content"], publicCreate: true, softDelete: true,
    schema: z.object({ parentId: z.string().max(100).nullable().optional(), nickname: text(40), email, content: text(2000), status }),
    publicSelect: ["id", "parentId", "nickname", "content", "createdAt"], publicWhere: { status: "approved", deletedAt: null },
  },
  albums: {
    delegate: "album", search: ["title", "slug", "description"],
    schema: z.object({ title: text(160), slug: z.string().trim().min(1).max(160).optional(), description: z.string().trim().max(2000).optional(), cover: mediaUrl.nullable().optional(), sort }),
    publicSelect: ["id", "title", "slug", "description", "cover", "sort", "createdAt"],
  },
  photos: {
    delegate: "photo", search: ["title", "description"],
    schema: z.object({ albumId: z.string().max(100).nullable().optional(), url: mediaUrl, thumbnail: mediaUrl.nullable().optional(), title: z.string().trim().max(160).optional(), description: z.string().trim().max(2000).optional(), sort }),
    publicSelect: ["id", "albumId", "url", "thumbnail", "title", "description", "sort", "createdAt"],
  },
  timeline: {
    delegate: "timelineEvent", search: ["title", "description", "type"],
    schema: z.object({ title: text(180), description: z.string().trim().max(3000).optional(), date: z.string().datetime(), icon: z.string().trim().max(60).optional(), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), type: z.enum(["life", "site", "creation", "milestone"]).optional(), sort }),
    publicSelect: ["id", "title", "description", "date", "icon", "color", "type", "sort", "createdAt"],
  },
  projects: {
    delegate: "project", search: ["name", "slug", "description", "techStack"],
    schema: z.object({ name: text(160), slug: z.string().trim().min(1).max(160).optional(), description: text(3000), screenshot: mediaUrl.nullable().optional(), techStack: jsonArray, url: url.nullable().optional(), repository: url.nullable().optional(), status: z.enum(["active", "completed", "archived", "disabled"]).optional(), sort }),
    publicSelect: ["id", "name", "slug", "description", "screenshot", "techStack", "url", "repository", "status", "sort", "createdAt"], publicWhere: { status: { not: "disabled" } },
  },
  library: {
    delegate: "libraryItem", search: ["title", "review", "tags"],
    schema: z.object({ kind: z.enum(["book", "movie", "series", "anime", "game", "music"]).optional(), title: text(200), cover: mediaUrl.nullable().optional(), rating: z.number().min(0).max(5).optional(), review: z.string().trim().max(5000).optional(), status: z.enum(["in_progress", "completed", "planned", "dropped"]).optional(), tags: jsonArray, sort }),
    publicSelect: ["id", "kind", "title", "cover", "rating", "review", "status", "tags", "sort", "createdAt"],
  },
  recommendations: {
    delegate: "recommendation", search: ["title", "url", "reason", "category"],
    schema: z.object({ title: text(200), url, reason: z.string().trim().max(2000).optional(), category: z.enum(["website", "tool", "article", "creator"]).optional(), enabled: z.boolean().optional(), sort }),
    publicSelect: ["id", "title", "url", "reason", "category", "sort", "createdAt"], publicWhere: { enabled: true },
  },
  subscribers: {
    delegate: "subscriber", search: ["email"], publicCreate: true,
    schema: z.object({ email, status: z.enum(["pending", "approved", "unsubscribed"]).optional() }),
    adminSelect: ["id", "email", "status", "createdAt", "updatedAt"],
  },
  notifications: {
    delegate: "notification", search: ["title", "content", "type"],
    schema: z.object({ userId: z.string().max(100).nullable().optional(), title: text(200), content: text(5000), type: z.enum(["system", "comment", "content", "security"]).optional(), readAt: z.string().datetime().nullable().optional() }),
    publicSelect: ["id", "title", "content", "type", "createdAt"], publicWhere: { userId: null },
  },
  series: {
    delegate: "series", search: ["title", "slug", "description"], softDelete: true,
    schema: z.object({ title: text(160), slug: z.string().trim().min(1).max(160).optional(), description: z.string().trim().max(5000).optional(), cover: mediaUrl.nullable().optional(), seoTitle: z.string().trim().max(100).nullable().optional(), seoDescription: z.string().trim().max(300).nullable().optional(), sort }),
    publicSelect: ["id", "title", "slug", "description", "cover", "seoTitle", "seoDescription", "sort", "createdAt"], publicWhere: { deletedAt: null },
  },
  redirects: {
    delegate: "postRedirect", search: ["oldSlug", "postId"],
    schema: z.object({ postId: text(100), oldSlug: z.string().trim().min(1).max(160).regex(/^[a-z0-9\-\u4e00-\u9fa5]+$/i) }),
  },
  reports: {
    delegate: "report", search: ["targetType", "targetId", "reason", "reporterEmail"],
    schema: z.object({ targetType: z.enum(["Post", "Comment", "GuestMessage"]), targetId: text(100), reason: text(2000), status: z.enum(["pending", "resolved", "rejected"]).optional(), note: z.string().trim().max(2000).optional(), reporterEmail: email.nullable().optional() }),
  },
  tasks: {
    delegate: "taskRun", search: ["type", "status", "detail"],
    schema: z.object({ type: text(100), status: z.enum(["queued", "running", "completed", "failed"]).optional(), detail: z.string().max(20000).optional(), runAt: z.string().datetime().optional() }),
  },
  "comment-policy": {
    delegate: "commentRule", search: ["name", "pattern"],
    schema: z.object({
      name: text(80),
      kind: z.enum(["keyword", "regex"]).optional(),
      pattern: text(500),
      action: z.enum(["reject", "pending"]).optional(),
      priority: z.number().int().min(0).max(10000).optional(),
      enabled: z.boolean().optional(),
    }),
    adminSelect: ["id", "name", "kind", "pattern", "action", "priority", "enabled", "hits", "createdAt", "updatedAt"],
  },
};

export function resourceConfig(name: string): Config & { name: ResourceName } {
  if (!(resourceNames as readonly string[]).includes(name)) throw new ApiError(404, "资源不存在");
  return { ...configs[name as ResourceName], name: name as ResourceName };
}

export function delegateFor(config: Config): Delegate {
  return prisma[config.delegate] as unknown as Delegate;
}

export function publicSelection(row: Row, fields: string[]) {
  return Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]]));
}

export function selectedFields(config: Config, isPublic: boolean) {
  return isPublic ? config.publicSelect : config.adminSelect;
}

export async function normalizeResourceData(config: Config & { name: ResourceName }, body: unknown, partial = false, publicSubmission = false) {
  const shape = partial ? config.schema.partial() : config.schema;
  const parsed = shape.parse(body) as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (value === undefined) continue;
    data[key] = typeof value === "string" && !["url", "repository", "src", "cover", "avatar", "screenshot", "thumbnail", "techStack", "tags"].includes(key) ? sanitizePlainText(value, 10_000) : value;
    if ((key === "date" || key === "readAt" || key === "runAt") && typeof value === "string") data[key] = new Date(value);
    if (key === "slug" && typeof value === "string") data[key] = slugify(value);
  }
  if (!partial) {
    if ("slug" in parsed && !data.slug) data.slug = slugify(String(data.title || data.name));
    if (config.name === "albums" && !data.slug) data.slug = slugify(String(data.title));
    if (config.name === "projects" && !data.slug) data.slug = slugify(String(data.name));
    if (publicSubmission && config.name === "friend-links") data.status = "pending";
    if (publicSubmission && config.name === "messages") data.status = "pending";
    if (publicSubmission && config.name === "subscribers") data.status = "pending";
    if (config.name === "subscribers") { data.status ||= "pending"; data.token = randomToken(); }
  }
  return data;
}
