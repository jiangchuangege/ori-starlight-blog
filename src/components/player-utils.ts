export type LyricLine = { time: number; text: string };

export function parseLyrics(source = ""): LyricLine[] {
  return source
    .split(/\r?\n/)
    .flatMap((line) => {
      const matches = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
      if (!matches.length) return [];
      const text = line.replace(/\[[^\]]+\]/g, "").trim();
      return matches.map((match) => ({
        time: Number(match[1]) * 60 + Number(match[2]) + Number(match[3] || 0) / (match[3]?.length === 2 ? 100 : 1000),
        text,
      }));
    })
    .sort((a, b) => a.time - b.time);
}

export function formatPlayerTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const minutes = Math.floor(value / 60);
  return `${minutes}:${Math.floor(value % 60).toString().padStart(2, "0")}`;
}

export function nextTrackIndex(current: number, length: number, mode: string, random = Math.random) {
  if (length <= 0) return -1;
  if (mode === "loop") return current;
  if (mode === "random" && length > 1) {
    let next = current;
    while (next === current) next = Math.floor(random() * length);
    return next;
  }
  return (current + 1) % length;
}
