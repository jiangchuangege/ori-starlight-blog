const STATIC_PREFIXES = ["/images/", "/videos/", "/music/", "/icons/"];

export function asset(url: string | null | undefined) {
  if (!url) return "";
  const base = process.env.NEXT_PUBLIC_ASSET_BASE || "";
  if (!base || !STATIC_PREFIXES.some((prefix) => url.startsWith(prefix))) return url;
  return `${base.replace(/\/$/, "")}${url}`;
}
