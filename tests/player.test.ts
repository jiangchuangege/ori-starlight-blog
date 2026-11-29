import { describe, expect, it } from "vitest";
import { formatPlayerTime, nextTrackIndex, parseLyrics } from "../src/components/player-utils";
import { extractToc, headingId } from "../src/components/markdown-utils";

describe("music player utilities", () => {
  it("parses multiple timestamps and sorts lyric lines", () => {
    expect(parseLyrics("[00:04.00] later\n[00:00.00] first\nnot lyrics")).toEqual([{ time: 0, text: "first" }, { time: 4, text: "later" }]);
  });
  it("handles malformed and empty time", () => {
    expect(formatPlayerTime(Number.NaN)).toBe("0:00");
    expect(formatPlayerTime(65.2)).toBe("1:05");
  });
  it("cycles, repeats and avoids immediate random repeat", () => {
    expect(nextTrackIndex(1, 3, "sequence")).toBe(2);
    expect(nextTrackIndex(2, 3, "sequence")).toBe(0);
    expect(nextTrackIndex(1, 3, "loop")).toBe(1);
    expect(nextTrackIndex(1, 3, "random", () => 0.9)).toBe(2);
    expect(nextTrackIndex(0, 0, "sequence")).toBe(-1);
  });
});

describe("markdown headings", () => {
  it("extracts stable accessible table of contents", () => {
    expect(headingId("Hello, 星光!")).toBe("hello-星光");
    expect(extractToc("## First\n### Child\n## First")).toEqual([{ id: "first", text: "First", level: 2 }, { id: "child", text: "Child", level: 3 }, { id: "first-1", text: "First", level: 2 }]);
  });
});
