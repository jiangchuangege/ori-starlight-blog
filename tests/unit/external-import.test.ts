import { describe, expect, it } from "vitest";
import {
  ExternalImportParseError,
  detectExternalFormat,
  parseExternalFile,
  parseGhostJson,
  parseHexoMarkdown,
  parseWordPressWxr,
} from "../../src/lib/external-import-parser";

describe("外部平台导入解析", () => {
  it("解析 WordPress 文章、分类、标签与正文，并忽略页面", () => {
    const xml = `<?xml version="1.0"?><rss><channel>
      <item><title>文章 &amp; 示例</title><link>https://example.com/post</link><content:encoded><![CDATA[<h2>标题</h2><p>正文</p>]]></content:encoded><wp:post_id>7</wp:post_id><wp:post_name>post</wp:post_name><wp:status>publish</wp:status><wp:post_type>post</wp:post_type><category domain="category"><![CDATA[技术]]></category><category domain="post_tag"><![CDATA[Next.js]]></category></item>
      <item><title>页面</title><wp:post_type>page</wp:post_type></item>
    </channel></rss>`;
    const result = parseWordPressWxr(xml);
    expect(result.posts).toHaveLength(1);
    expect(result.posts[0]).toMatchObject({ sourceId: "7", content: "## 标题\n\n正文" });
    expect(result.posts[0].data).toMatchObject({ title: "文章 & 示例", slug: "post", status: "publish", categories: ["技术"], tags: ["Next.js"] });
  });

  it("拒绝带 DOCTYPE 或自定义实体的 WXR", () => {
    expect(() => parseWordPressWxr("<!DOCTYPE rss [<!ENTITY xxe SYSTEM \"file:///secret\">]><rss><channel /></rss>")).toThrow(ExternalImportParseError);
    expect(() => parseWordPressWxr("<rss><channel><title>&custom;</title></channel></rss>")).toThrow("不支持的实体");
  });

  it("解析 Hexo frontmatter、封面、草稿与 Markdown 正文", () => {
    const result = parseHexoMarkdown(`---\ntitle: Hexo 示例\nslug: hexo-example\npublished: false\nphotos:\n  - /images/cover.jpg\ntags:\n  - 写作\n---\n\n## 正文\n\n- [x] 已迁移`);
    expect(result.posts[0].data).toMatchObject({ title: "Hexo 示例", slug: "hexo-example", cover: "/images/cover.jpg", status: "draft", tags: ["写作"] });
    expect(result.posts[0].content).toContain("- [x] 已迁移");
  });

  it("解析 Ghost HTML、关联标签并忽略页面", () => {
    const result = parseGhostJson(JSON.stringify({ db: [{ data: {
      posts: [
        { id: "p1", type: "post", title: "Ghost 示例", slug: "ghost-example", html: "<h2>标题</h2><p>正文</p>", status: "published" },
        { id: "p2", type: "page", title: "关于", html: "<p>页面</p>" },
      ],
      tags: [{ id: "t1", name: "创作" }],
      posts_tags: [{ post_id: "p1", tag_id: "t1" }],
    } }] }));
    expect(result.posts).toHaveLength(1);
    expect(result.posts[0].content).toBe("## 标题\n\n正文");
    expect(result.posts[0].data.tags).toEqual(["创作"]);
    expect(result.warnings[0]).toContain("已忽略 1 个");
  });

  it("按扩展名和内容识别格式，并拒绝未知文件", () => {
    expect(detectExternalFormat("backup.wxr", "")).toBe("wordpress");
    expect(detectExternalFormat("post.markdown", "")).toBe("hexo");
    expect(detectExternalFormat("ghost.json", "")).toBe("ghost");
    expect(detectExternalFormat("post.txt", "---\ntitle: 示例\n---")).toBe("hexo");
    expect(() => parseExternalFile("post.txt", "plain text")).toThrow("无法识别");
  });
});
