import { describe, expect, it } from "vitest";
import { parseFrontmatter, validateParsed, resolveTitle, type ParsedFile } from "../../src/lib/md-import";

function parsed(raw: string, fileName = "post.md"): ParsedFile {
  const value = parseFrontmatter(raw);
  return { fileName, raw, ...value };
}

describe("Markdown 导入解析与校验", () => {
  it("保留 UTF-8 BOM 后的中文、Emoji，并统一解析 frontmatter 数组", () => {
    const result = parseFrontmatter("\uFEFF---\r\ntitle: 星光 ✨\r\nslug: starlight\r\ntags: [Next.js, 生活]\r\ncategories:\r\n  - 随笔\r\ndraft: true\r\n---\r\n正文 🌟\r\n第二行");
    expect(result.data).toMatchObject({ title: "星光 ✨", slug: "starlight", tags: ["Next.js", "生活"], categories: ["随笔"], draft: true });
    expect(result.content).toContain("正文 🌟");
  });

  it("提示本地图片上传与外链图片 alt，而不改写正文", () => {
    const value = parsed("---\ntitle: 图片文章\n---\n![](images/local.png)\n![封面](https://example.com/cover.jpg)");
    const validation = validateParsed(value);
    expect(validation.errors).toEqual([]);
    expect(validation.warnings.some((item) => item.includes("本地相对路径图片"))).toBe(true);
    expect(validation.warnings.some((item) => item.includes("缺少 alt"))).toBe(true);
    expect(value.content).toContain("https://example.com/cover.jpg");
  });

  it("对非法封面、错误日期和正文为空给出明确错误", () => {
    const validation = validateParsed(parsed("---\nslug: bad_post\ndate: not-a-date\ncover: images/cover.jpg\n---\n   "));
    expect(validation.errors.some((item) => item.includes("不是合法日期"))).toBe(true);
    expect(validation.errors.some((item) => item.includes("cover"))).toBe(true);
    expect(validation.errors).toContain("正文为空");
  });

  it("拒绝无法解码的替换字符并保留合法特殊字符", () => {
    expect(validateParsed(parsed("---\ntitle: 编码\n---\n坏字符 �")).errors.some((item) => item.includes("UTF-8"))).toBe(true);
    expect(validateParsed(parsed("---\ntitle: 编码\n---\n中文 & <tag> ✅")).errors).toEqual([]);
  });
});

describe("Markdown 导入标题回退", () => {
  it("frontmatter 无 title 时回退到正文首个 # 一级标题，并从正文移除该行", () => {
    const raw = "# 星屿日志：完整架构\n\n正文第一段\n\n## 小节";
    const file = parsed(raw, "doc.md");
    const { title, content } = resolveTitle(file);
    expect(title).toBe("星屿日志：完整架构");
    expect(content).not.toContain("# 星屿日志：完整架构");
    expect(content).toContain("正文第一段");
    expect(validateParsed(file).errors).toEqual([]);
  });

  it("支持带闭合 # 和前导空行的一级标题", () => {
    const raw = "\n\n#  带闭合的标题  #\n内容";
    const { title, content } = resolveTitle(parsed(raw, "doc.md"));
    expect(title).toBe("带闭合的标题");
    expect(content).toBe("内容");
  });

  it("frontmatter 无 title 且正文无 # 时回退到文件名（去扩展名）", () => {
    const file = parsed("只有正文，没有标题行", "星屿日志-搭建文档.md");
    const { title } = resolveTitle(file);
    expect(title).toBe("星屿日志-搭建文档");
    expect(validateParsed(file).errors).not.toContain("title 字段缺失或为空（文章标题必填）");
  });

  it("frontmatter 有 title 时优先使用，且不移除正文里的 # 行", () => {
    const raw = "---\ntitle: 官方标题\n---\n# 正文里的标题\n\n内容";
    const file = parsed(raw, "a.md");
    const { title, content } = resolveTitle(file);
    expect(title).toBe("官方标题");
    expect(content).toContain("# 正文里的标题");
  });
});
