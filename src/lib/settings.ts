import { prisma } from "./db";
import { ApiError } from "./api";
import { cacheDel, cacheGetJson, cacheSetJson } from "./cache";

export const defaultSettings: Record<string, string> = {
  siteName: "星屿日志",
  tagline: "在星光与森林之间，记录代码、文字与热爱。",
  siteDescription: "一座收藏创作、生活与微光的个人数字花园。",
  siteUrl: "",
  siteLogo: "",
  siteKeywords: "二次元,博客,创作,编程,生活",
  defaultLanguage: "zh-CN",
  heroTitle: "追逐星光，记录热爱",
  heroSubtitle: "欢迎来到星屿，愿每一次停留都有新的发现",
  backgroundVideo: "/videos/bg.mp4",
  backgroundPoster: "/images/bg-poster.jpg",
  mobilePoster: "/images/bg-poster-mobile.jpg",
  backgroundEnabled: "true",
  backgroundOverlayOpacity: "0.74",
  themeColor: "#8b5cf6",
  socialGithub: "",
  socialTwitter: "",
  socialBilibili: "",
  socialEmail: "",
  socialRss: "/rss.xml",
  footerText: "以文字与代码，收藏每一束微光。",
  copyright: "© 星屿日志",
  icp: "",
  policeIcp: "",
  playerEnabled: "true",
  defaultVolume: "0.7",
  playerAutoplay: "false",
  playerRandom: "false",
  commentsEnabled: "true",
  commentApproval: "true",
  messagesEnabled: "true",
  searchEnabled: "true",
  likesEnabled: "true",
  subscribeEnabled: "true",
  musicEnabled: "true",
  seoTitle: "星屿日志 · 在星光与代码之间",
  seoDescription: "记录 Web 开发、二次元文化与温柔生活的个人博客。",
  seoKeywords: "星屿日志,技术博客,二次元",
  seoRobots: "index,follow",
  sitemapEnabled: "true",
  analyticsCode: "",
  maintenanceMode: "false",
  maintenanceMessage: "星屿正在整备星光，请稍后再来。",
  maintenanceAllowSearchEngines: "false",
  announcementEnabled: "false",
  announcementText: "",
  announcementLink: "",
  paymentQrEnabled: "false",
  paymentQrImage: "",
  supportWechatQr: "",
  supportAlipayQr: "",
  paymentCaption: "请作者喝杯咖啡 ☕",
  aboutWritingEnabled: "false",
  helpCenterEnabled: "true",
  registrationEnabled: "true",
  registrationApproval: "true",
  pwaEnabled: "true",
  friendLinksEnabled: "true",
  backgroundMobileEnabled: "false",
  backgroundReducedMotion: "true",
  backgroundPreload: "none",
  autoExcerptLength: "240",
  mermaidEnabled: "true",
  plantUmlEnabled: "false",
  codeLineNumbers: "true",
  codeTheme: "github-dark",
  guestCommentsEnabled: "true",
  loginCommentsOnly: "false",
  commentEmailRequired: "true",
  commentCaptchaEnabled: "false",
  commentRateLimit: "5",
  commentRateWindowMinutes: "10",
  commentPolicy: "pre",
  commentShowIp: "false",
  commentShowUa: "false",
  commentNotifyAdmin: "true",
  commentNotifyReplies: "true",
  commentWebhookUrl: "",
  commentWebhookSecret: "",
  commentEmailTemplate: "《{{postTitle}}》收到新评论：{{content}}",
  watermarkEnabled: "false",
  watermarkText: "星屿日志",
  watermarkPosition: "south-east",
  watermarkOpacity: "0.35",
  mediaCdnDomain: "",
  webpEnabled: "true",
  avifEnabled: "false",
  keepOriginalImage: "true",
  imageMaxWidth: "2400",
  i18nEnabled: "false",
  interfaceLanguage: "zh-CN",
  rtlEnabled: "false",
  recommendationWeight: "1",
  searchCacheSeconds: "30",
  statsCacheSeconds: "60",
  githubOAuthEnabled: "false",
  githubClientId: "",
  githubClientSecret: "",
  googleOAuthEnabled: "false",
  googleClientId: "",
  googleClientSecret: "",
  qqOAuthEnabled: "false",
  qqClientId: "",
  qqClientSecret: "",
  wechatOAuthEnabled: "false",
  wechatClientId: "",
  wechatClientSecret: "",
};

const privateKeys = new Set(["analyticsCode", "commentWebhookUrl", "commentWebhookSecret", ...Object.keys(defaultSettings).filter((key) => /ClientSecret$/.test(key))]);
const publicKeys = new Set(Object.keys(defaultSettings).filter((key) => !privateKeys.has(key)));

export function settingGroup(key: string): string {
  if (key.startsWith("seo") || key === "sitemapEnabled") return "seo";
  if (key.startsWith("maintenance") || key.startsWith("registration") || key === "pwaEnabled") return "system";
  if (/OAuth|ClientId|ClientSecret/.test(key)) return "security";
  if (key.startsWith("comment") || key.startsWith("guestComments") || key.startsWith("loginComments")) return "comments";
  if (["watermarkEnabled", "watermarkText", "watermarkPosition", "watermarkOpacity", "mediaCdnDomain", "webpEnabled", "avifEnabled", "keepOriginalImage", "imageMaxWidth"].includes(key)) return "media";
  if (["mermaidEnabled", "plantUmlEnabled", "codeLineNumbers", "codeTheme", "autoExcerptLength", "i18nEnabled", "interfaceLanguage", "rtlEnabled"].includes(key)) return "content";
  if (["recommendationWeight", "searchCacheSeconds", "statsCacheSeconds"].includes(key)) return "performance";
  if (key.startsWith("player") || key === "musicEnabled") return "player";
  if (key.startsWith("background")) return "appearance";
  if (key.startsWith("announcement") || key.startsWith("payment") || key.startsWith("support") || key.startsWith("aboutWriting") || key.startsWith("helpCenter")) return "content";
  if (["siteLogo", "themeColor", "defaultLanguage", "socialGithub", "socialTwitter", "socialBilibili", "socialEmail", "socialRss", "footerText", "copyright", "icp", "policeIcp"].includes(key)) return "branding";
  return "general";
}

const SETTINGS_CACHE_KEY = "settings:public";
const SETTINGS_CACHE_TTL_SECONDS = 300;

export async function clearSettingsCache() {
  await cacheDel(SETTINGS_CACHE_KEY);
}

export async function getPublicSettings(force = false): Promise<Record<string, string>> {
  if (!force) {
    const cached = await cacheGetJson<Record<string, string>>(SETTINGS_CACHE_KEY);
    if (cached) return cached;
  }
  const rows = await prisma.setting.findMany({ where: { isPublic: true, key: { in: [...publicKeys] } } });
  const value = { ...defaultSettings, ...Object.fromEntries(rows.map((row) => [row.key, row.value])) };
  await cacheSetJson(SETTINGS_CACHE_KEY, value, SETTINGS_CACHE_TTL_SECONDS);
  return value;
}

export async function getAllSettings() {
  const rows = await prisma.setting.findMany({ orderBy: [{ group: "asc" }, { key: "asc" }] });
  return { ...defaultSettings, ...Object.fromEntries(rows.map((row) => [row.key, row.value])) };
}

export async function getSetting(key: string): Promise<string> {
  if (!(key in defaultSettings)) return "";
  if (publicKeys.has(key)) {
    const values = await getPublicSettings();
    return values[key] ?? defaultSettings[key] ?? "";
  }
  const row = await prisma.setting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? defaultSettings[key] ?? "";
}

export async function updateSettings(input: Record<string, string | number | boolean>) {
  const entries = Object.entries(input);
  if (!entries.length || entries.length > 200) throw new ApiError(400, "设置项数量不正确");
  for (const [key, raw] of entries) {
    if (!(key in defaultSettings)) throw new ApiError(400, `不支持的设置项：${key}`);
    const value = String(raw).slice(0, 20_000);
    if (key === "themeColor" && !/^#[0-9a-fA-F]{6}$/.test(value)) throw new ApiError(400, "主题色格式不正确");
    if (key === "defaultVolume" && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 1)) throw new ApiError(400, "默认音量应在 0 到 1 之间");
    if (key === "backgroundOverlayOpacity" || key === "watermarkOpacity") {
      if (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 1) throw new ApiError(400, `${key} 应在 0 到 1 之间`);
    }
    if (["autoExcerptLength", "commentRateLimit", "commentRateWindowMinutes", "imageMaxWidth", "searchCacheSeconds", "statsCacheSeconds"].includes(key) && (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 100000)) throw new ApiError(400, `${key} 必须是非负整数`);
    if (key === "commentPolicy" && !["pre", "post"].includes(value)) throw new ApiError(400, "评论审核策略不正确");
    if (key === "commentWebhookUrl" && value) {
      try { const url = new URL(value); if (url.protocol !== "https:" && process.env.NODE_ENV === "production") throw new Error(); } catch { throw new ApiError(400, "Webhook 必须使用有效的 HTTPS 地址"); }
    }
    if (key === "mediaCdnDomain" && value && !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/.*)?$/i.test(value)) throw new ApiError(400, "CDN 域名必须是有效的 HTTPS 地址");
    if (["siteUrl", "socialGithub", "socialTwitter", "socialBilibili"].includes(key) && value) {
      try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      } catch { throw new ApiError(400, `${key} 必须是有效的 HTTP(S) 地址`); }
    }
    await prisma.setting.upsert({
      where: { key },
      update: { value, isPublic: publicKeys.has(key) },
      create: {
        key, value, isPublic: publicKeys.has(key),
        group: settingGroup(key),
      },
    });
  }
  await clearSettingsCache();
  return getAllSettings();
}
