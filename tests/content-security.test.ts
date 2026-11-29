import { describe, expect, it } from "vitest";
import { makeExcerpt, readingTime, safeJsonArray, slugify, toDate } from "../src/lib/utils";
import { passwordStrengthError, redactLog, sanitizePlainText } from "../src/lib/security";

describe("content utilities", () => {
  it("normalizes unicode slugs and bounds their length", () => {
    expect(slugify("  Hello, 星光!  ")).toBe("hello-星光");
    expect(slugify("A".repeat(200))).toHaveLength(160);
  });

  it("estimates mixed Chinese and English reading time", () => {
    expect(readingTime("")).toBe(1);
    expect(readingTime("字".repeat(700))).toBe(2);
    expect(readingTime("```ts\nconst hidden = true\n```\n" + "word ".repeat(440))).toBe(2);
  });

  it("creates plain excerpts and safely parses arrays and dates", () => {
    expect(makeExcerpt("# 标题\n[链接](https://example.com)")).toBe("标题 链接");
    expect(safeJsonArray("[\"a\",2]")).toEqual(["a", "2"]);
    expect(safeJsonArray("broken")).toEqual([]);
    expect(toDate("")).toBeNull();
    expect(() => toDate("not-a-date")).toThrow(TypeError);
  });
});

describe("security utilities", () => {
  it("removes markup and control characters from plain input", () => {
    expect(sanitizePlainText(" <b>你好</b>\u0000 ")).toBe("你好");
  });

  it("enforces strong passwords", () => {
    expect(passwordStrengthError("short")).toMatch("12");
    expect(passwordStrengthError("alllowercase_1234")).toMatch("大小写");
    expect(passwordStrengthError("A-Unique_Password_2026")).toBeNull();
  });

  it("redacts credentials from structured audit details", () => {
    expect(redactLog({ password: "visible?", nested: { accessToken: "secret" }, message: "ok" })).toEqual({
      password: "[redacted]", nested: { accessToken: "[redacted]" }, message: "ok",
    });
  });
});
