import { describe, expect, it } from "vitest";
import { clamp, makeExcerpt, readingTime, safeJsonArray, slugify, toDate } from "../../src/lib/utils";

describe("内容工具", () => {
  it("生成可读且安全的中英文 slug", () => {
    expect(slugify("  Hello, Next.js 15! ")).toBe("hello-next-js-15");
    expect(slugify("星屿 日志")).toBe("星屿-日志");
    expect(slugify("---")).toMatch(/^entry-/);
  });

  it("按中英文内容估算阅读时长并生成摘要", () => {
    expect(readingTime("")).toBe(1);
    expect(readingTime("星".repeat(701))).toBe(3);
    expect(makeExcerpt("# 标题\n\n**正文** [链接](https://example.com)", 20)).not.toContain("#");
  });

  it("处理日期、JSON 数组和数值边界", () => {
    expect(toDate(null)).toBeNull();
    expect(toDate("2026-01-01T00:00:00.000Z")?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(() => toDate("invalid")).toThrow(TypeError);
    expect(safeJsonArray("[\"Next.js\",2]")).toEqual(["Next.js", "2"]);
    expect(safeJsonArray("bad")).toEqual([]);
    expect(clamp(20, 1, 100)).toBe(20);
    expect(clamp(200, 1, 100)).toBe(100);
  });
});
