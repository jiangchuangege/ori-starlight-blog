import { describe, expect, it } from "vitest";
import { ruleMatches } from "../../src/lib/comment-rules";

describe("评论安全策略匹配", () => {
  it("关键词规则忽略大小写并支持 | 分隔", () => {
    const rule = { kind: "keyword", pattern: "代购|加微信|返利" };
    expect(ruleMatches(rule, "这个可以代购吗")).toBe(true);
    expect(ruleMatches(rule, "请加微信详聊")).toBe(true);
    expect(ruleMatches(rule, "FANLI 返利")).toBe(true);
    expect(ruleMatches(rule, "这篇文章写得很好")).toBe(false);
  });

  it("正则规则按表达式匹配", () => {
    const rule = { kind: "regex", pattern: "https?://\\S+" };
    expect(ruleMatches(rule, "看这里 https://spam.example.com/x")).toBe(true);
    expect(ruleMatches(rule, "没有链接的评论")).toBe(false);
  });

  it("非法正则不会抛出异常，视为不命中", () => {
    const rule = { kind: "regex", pattern: "([" };
    expect(ruleMatches(rule, "任意内容")).toBe(false);
  });

  it("空关键词不会误伤", () => {
    expect(ruleMatches({ kind: "keyword", pattern: " | " }, "正常评论")).toBe(false);
  });
});
