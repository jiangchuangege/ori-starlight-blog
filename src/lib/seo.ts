export const SITEMAP_PAGE_SIZE = 1000;
export const SITEMAP_TYPES = ["posts", "tags", "categories", "authors"] as const;
export type SitemapType = typeof SITEMAP_TYPES[number];

export function siteUrl(path = ""): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  if (!path) return base;
  return `${base}/${path.replace(/^\/+/, "")}`;
}

export function absoluteUrl(value: string | undefined | null, base = siteUrl()): string | undefined {
  const input = value?.trim();
  if (!input) return undefined;
  try { return new URL(input, `${base.replace(/\/+$/, "")}/`).toString(); } catch { return undefined; }
}

export function escapeXml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[<>&'\"]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[char]!);
}

export function positivePage(value: string | null): number {
  if (!value || !/^\d+$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function pageUrl(path: string, page: number): string {
  const url = new URL(siteUrl(path));
  url.searchParams.set("page", String(page));
  return url.toString();
}

export function paginationLinks(path: string, page: number, totalPages: number): { rel: string; url: string }[] {
  const last = Math.max(1, totalPages);
  const links = [{ rel: "self", url: pageUrl(path, page) }, { rel: "first", url: pageUrl(path, 1) }, { rel: "last", url: pageUrl(path, last) }];
  if (page > 1) links.push({ rel: "prev", url: pageUrl(path, page - 1) });
  if (page < last) links.push({ rel: "next", url: pageUrl(path, page + 1) });
  return links;
}

export function linkHeader(path: string, page: number, totalPages: number): string {
  return paginationLinks(path, page, totalPages).map(({ rel, url }) => `<${url}>; rel="${rel}"`).join(", ");
}

export function publicPostWhere(now = new Date()): Record<string, unknown> {
  return {
    status: "published",
    deletedAt: null,
    visibility: "public",
    AND: [
      { publishedAt: { not: null } },
      { publishedAt: { lte: now } },
      { OR: [{ unpublishAt: null }, { unpublishAt: { gt: now } }] },
    ],
  };
}

export function sitemapPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / SITEMAP_PAGE_SIZE));
}

type JsonLdInput = Record<string, unknown>;

function isoDate(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function clean(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (value instanceof Date) return isoDate(value);
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    const items = value.map(clean).filter((entry) => entry !== undefined);
    return items.length ? items : undefined;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as JsonLdInput)
      .map(([key, entry]) => [key, clean(entry)] as const)
      .filter(([, entry]) => entry !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return undefined;
}

function document(type: string, input: JsonLdInput): Record<string, unknown> {
  return clean({ "@context": "https://schema.org", "@type": type, ...input }) as Record<string, unknown>;
}

/** 可安全放入内联 application/ld+json script 的 JSON。 */
export function serializeJsonLd(value: unknown): string {
  const cleaned = clean(value);
  if (cleaned === undefined) return "";
  return JSON.stringify(cleaned)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export type PersonJsonLdInput = {
  name?: string;
  url?: string;
  image?: string;
  description?: string;
  email?: string;
  jobTitle?: string;
  sameAs?: string[];
};

export type OrganizationJsonLdInput = {
  name?: string;
  url?: string;
  logo?: string;
  description?: string;
  email?: string;
  sameAs?: string[];
};

function person(input: PersonJsonLdInput): JsonLdInput {
  return {
    "@type": "Person",
    name: input.name,
    url: absoluteUrl(input.url),
    image: absoluteUrl(input.image),
    description: input.description,
    email: input.email?.trim() ? `mailto:${input.email.trim().replace(/^mailto:/i, "")}` : undefined,
    jobTitle: input.jobTitle,
    sameAs: input.sameAs,
  };
}

function organization(input: OrganizationJsonLdInput): JsonLdInput {
  return {
    "@type": "Organization",
    name: input.name,
    url: absoluteUrl(input.url),
    logo: absoluteUrl(input.logo),
    description: input.description,
    email: input.email?.trim() ? `mailto:${input.email.trim().replace(/^mailto:/i, "")}` : undefined,
    sameAs: input.sameAs,
  };
}

export function personJsonLd(input: PersonJsonLdInput): Record<string, unknown> {
  return document("Person", person(input));
}

export function organizationJsonLd(input: OrganizationJsonLdInput): Record<string, unknown> {
  return document("Organization", organization(input));
}

export type SearchActionJsonLdInput = {
  target?: string;
  url?: string;
  queryParameter?: string;
  name?: string;
};

export function searchActionJsonLd(input: SearchActionJsonLdInput): Record<string, unknown> {
  const parameter = input.queryParameter?.trim() || "q";
  const searchUrl = absoluteUrl(input.url);
  const target = input.target?.trim() || (searchUrl ? `${searchUrl}${searchUrl.includes("?") ? "&" : "?"}${encodeURIComponent(parameter)}={search_term_string}` : undefined);
  return clean({
    "@type": "SearchAction",
    name: input.name,
    target: target ? { "@type": "EntryPoint", urlTemplate: target } : undefined,
    "query-input": target ? `required name=search_term_string` : undefined,
  }) as Record<string, unknown>;
}

export type WebsiteJsonLdInput = {
  name?: string;
  alternateName?: string;
  url?: string;
  description?: string;
  inLanguage?: string;
  search?: SearchActionJsonLdInput;
};

export function websiteJsonLd(input: WebsiteJsonLdInput): Record<string, unknown> {
  return document("WebSite", {
    name: input.name,
    alternateName: input.alternateName,
    url: absoluteUrl(input.url),
    description: input.description,
    inLanguage: input.inLanguage,
    potentialAction: input.search ? searchActionJsonLd(input.search) : undefined,
  });
}

export type ArticleJsonLdInput = {
  headline?: string;
  title?: string;
  description?: string;
  url?: string;
  mainEntityOfPage?: string;
  image?: string | string[];
  datePublished?: string | Date;
  dateModified?: string | Date;
  author?: string | PersonJsonLdInput | (string | PersonJsonLdInput)[];
  publisher?: string | OrganizationJsonLdInput;
  keywords?: string | string[];
  articleSection?: string | string[];
  inLanguage?: string;
  wordCount?: number;
};

export function articleJsonLd(input: ArticleJsonLdInput): Record<string, unknown> {
  const authors = Array.isArray(input.author) ? input.author : input.author !== undefined ? [input.author] : [];
  const url = absoluteUrl(input.mainEntityOfPage || input.url);
  return document("Article", {
    headline: input.headline?.trim() || input.title,
    description: input.description,
    url: absoluteUrl(input.url),
    mainEntityOfPage: url ? { "@type": "WebPage", "@id": url } : undefined,
    image: (Array.isArray(input.image) ? input.image : [input.image]).map((image) => absoluteUrl(image)).filter(Boolean),
    datePublished: isoDate(input.datePublished),
    dateModified: isoDate(input.dateModified),
    author: authors.map((author) => typeof author === "string" ? { "@type": "Person", name: author } : person(author)),
    publisher: typeof input.publisher === "string" ? { "@type": "Organization", name: input.publisher } : input.publisher ? organization(input.publisher) : undefined,
    keywords: Array.isArray(input.keywords) ? input.keywords.join(",") : input.keywords,
    articleSection: input.articleSection,
    inLanguage: input.inLanguage,
    wordCount: input.wordCount,
  });
}

export type BreadcrumbItem = { name?: string; url?: string; item?: string };

export function breadcrumbJsonLd(input: BreadcrumbItem[] | { items: BreadcrumbItem[] }): Record<string, unknown> {
  const items = (Array.isArray(input) ? input : input.items).filter((item) => item.name?.trim() || item.item?.trim() || item.url?.trim());
  return document("BreadcrumbList", {
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.item || item.url),
    })),
  });
}
