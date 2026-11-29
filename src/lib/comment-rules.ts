import { prisma } from "./db";

/**
 * 纯函数：判断单条规则是否命中文本。
 * keyword 规则用 | 分隔多个关键词（任一命中即算命中），regex 规则按正则匹配。
 * 正则写错时视为不命中，避免一条坏规则导致评论功能整体不可用。
 */
export function ruleMatches(rule: { kind: string; pattern: string }, text: string): boolean {
  const haystack = text.toLowerCase();
  if (rule.kind === "regex") {
    try {
      return new RegExp(rule.pattern, "i").test(text);
    } catch {
      return false;
    }
  }
  return rule.pattern
    .split("|")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .some((part) => haystack.includes(part));
}

export type CommentRuleVerdict =
  | { action: "allow" }
  | { action: "pending"; ruleName: string }
  | { action: "reject"; ruleName: string };

/**
 * 按优先级（数值小的先）依次检查启用的规则：
 * - reject：直接拒绝这次提交
 * - pending：强制进入待审核（命中即停止后续检查）
 * 命中会累加该规则的 hits 计数，便于后台观察效果。
 * 规则读取失败时不阻塞评论，按放行处理。
 */
export async function evaluateCommentRules(text: string): Promise<CommentRuleVerdict> {
  let rules: Array<{ id: string; name: string; kind: string; pattern: string; action: string }>;
  try {
    rules = await prisma.commentRule.findMany({
      where: { enabled: true },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, kind: true, pattern: true, action: true },
    });
  } catch {
    return { action: "allow" };
  }
  for (const rule of rules) {
    if (!ruleMatches(rule, text)) continue;
    await prisma.commentRule.update({ where: { id: rule.id }, data: { hits: { increment: 1 } } }).catch(() => undefined);
    if (rule.action === "reject") return { action: "reject", ruleName: rule.name };
    return { action: "pending", ruleName: rule.name };
  }
  return { action: "allow" };
}
