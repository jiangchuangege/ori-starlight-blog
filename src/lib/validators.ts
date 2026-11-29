import { z } from "zod";

const nullableUrl = z.union([z.string().url().max(2_000), z.string().startsWith("/").max(2_000), z.literal(""), z.null()]).optional();
const nullableDate = z.union([z.string().datetime({ offset: true }), z.string().datetime(), z.null()]).optional();
const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(12).max(128);

export const loginSchema = z.object({ username: z.string().trim().min(2).max(100), password: z.string().min(1).max(128), remember: z.boolean().optional() });
export const registerSchema = z.object({ username: z.string().trim().regex(/^[a-zA-Z0-9_\-\u4e00-\u9fa5]{2,30}$/), email, password });
export const passwordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
export const postSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(160).optional(),
  excerpt: z.string().max(500).optional(),
  content: z.string().min(1).max(2_000_000),
  cover: nullableUrl,
  status: z.enum(["draft", "pending", "published", "scheduled", "withdrawn"]).optional(),
  publishedAt: nullableDate,
  scheduledAt: nullableDate,
  unpublishAt: nullableDate,
  visibility: z.enum(["public", "private", "password", "login"]).optional(),
  accessPassword: z.string().min(4).max(128).nullable().optional(),
  allowComments: z.boolean().optional(),
  allowLikes: z.boolean().optional(),
  reviewStatus: z.enum(["draft", "pending", "approved", "rejected"]).optional(),
  reviewNote: z.string().max(2000).optional(),
  copyright: z.enum(["original", "reprinted", "authorized"]).optional(),
  license: z.enum(["all-rights-reserved", "cc-by", "cc-by-sa", "cc-by-nc", "cc-by-nc-sa", "cc0"]).optional(),
  sourceUrl: nullableUrl,
  seriesId: z.string().max(100).nullable().optional(),
  seriesOrder: z.number().int().min(0).max(100000).optional(),
  translationKey: z.string().max(100).nullable().optional(),
  pinned: z.boolean().optional(),
  readingTime: z.number().int().min(1).max(10_000).optional(),
  seoTitle: z.string().max(100).nullable().optional(),
  seoDescription: z.string().max(300).nullable().optional(),
  language: z.enum(["zh-CN", "zh-TW", "en", "ja"]).optional(),
  categoryId: z.string().max(100).nullable().optional(),
  tagIds: z.array(z.string().min(1).max(100)).max(30).optional(),
  version: z.number().int().positive().optional(),
  autosave: z.boolean().optional(),
});
export const postPatchSchema = postSchema.partial().extend({ title: z.string().trim().min(1).max(120).optional(), content: z.string().min(1).max(2_000_000).optional() });
export const bulkSchema = z.object({ ids: z.array(z.string().min(1)).min(1).max(100), action: z.enum(["publish", "draft", "pin", "unpin", "delete", "approve", "reject", "spam"]).optional(), status: z.string().max(30).optional(), pinned: z.boolean().optional() });
export const taxonomySchema = z.object({
  name: z.string().trim().min(1).max(80),
  slug: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(500).optional(),
  sort: z.number().int().min(-10000).max(10000).optional(),
  parentId: z.string().max(100).nullable().optional(),
  seoAlias: z.string().max(160).nullable().optional(),
});
export const commentSchema = z.object({
  postId: z.string().min(1).max(100),
  parentId: z.string().max(100).nullable().optional(),
  nickname: z.string().trim().min(1).max(40),
  email,
  website: z.union([z.string().url().max(500), z.literal(""), z.null()]).optional(),
  content: z.string().trim().min(2).max(2_000),
  captchaToken: z.string().max(500).optional(),
  captchaAnswer: z.string().max(20).optional(),
});
export const commentPatchSchema = z.object({ status: z.enum(["pending", "approved", "rejected", "spam"]).optional(), content: z.string().trim().min(2).max(2_000).optional() });
export const mediaPatchSchema = z.object({ originalName: z.string().trim().min(1).max(180).optional(), thumbnail: nullableUrl, groupName: z.string().trim().min(1).max(80).optional(), restored: z.boolean().optional() });
export const musicSchema = z.object({
  name: z.string().trim().min(1).max(160), artist: z.string().trim().min(1).max(160).optional(),
  album: z.string().max(160).optional(), cover: nullableUrl, src: z.string().min(1).max(2_000),
  lyrics: z.string().max(100_000).optional(), sort: z.number().int().min(-10000).max(10000).optional(), enabled: z.boolean().optional(),
});
export const userSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9_\-\u4e00-\u9fa5]{2,30}$/),
  email, password: password.optional(), role: z.enum(["admin", "editor", "user"]).optional(), status: z.enum(["active", "disabled", "pending"]).optional(), avatar: nullableUrl,
  bio: z.string().max(2000).optional(), socialLinks: z.string().max(5000).refine((value) => { try { const links = JSON.parse(value) as unknown; return Boolean(links && typeof links === "object" && !Array.isArray(links) && Object.values(links).every((url) => typeof url === "string" && /^https?:\/\//.test(url))); } catch { return false; } }, "社交链接必须是仅含 HTTP(S) 地址的 JSON 对象").optional(),
});
export const userPatchSchema = userSchema.partial();
export const settingsSchema = z.object({ settings: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])) }).or(z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])));
export const likeSchema = z.object({ fingerprint: z.string().trim().min(8).max(200).optional() });
export const visitSchema = z.object({ path: z.string().trim().min(1).max(255).regex(/^\//) });
export const idSchema = z.object({ id: z.string().min(1).max(100) });

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  return schema.parse(value);
}
