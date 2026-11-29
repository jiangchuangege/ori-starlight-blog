export type TocItem = { id: string; text: string; level: number };

export function headingId(value: string) {
  return value.toLowerCase().trim().replace(/[`*_~[\]()]/g, "").replace(/[^\p{Letter}\p{Number}\u4e00-\u9fff -]/gu, "").replace(/\s+/g, "-") || "section";
}

export function extractToc(markdown: string): TocItem[] {
  const seen = new Map<string, number>();
  return markdown.split(/\r?\n/).flatMap((line) => {
    const match = /^(#{2,3})\s+(.+)$/.exec(line.trim());
    if (!match) return [];
    const text = match[2].replace(/[`*]/g, "").trim();
    const base = headingId(text);
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return [{ id: count ? `${base}-${count}` : base, text, level: match[1].length }];
  });
}
