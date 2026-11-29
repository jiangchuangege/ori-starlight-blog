import { describe, expect, it } from "vitest";
import { commentSchema, loginSchema, postPatchSchema, settingsSchema, userSchema, visitSchema } from "../../src/lib/validators";

describe("Zod 4 输入校验", () => {
  it("校验登录和匿名评论", () => {
    expect(loginSchema.parse({ username: "admin", password: "secret" }).username).toBe("admin");
    expect(commentSchema.parse({ postId: "post_1", nickname: "访客", email: "READER@EXAMPLE.COM", content: "认真的一条评论" }).email).toBe("reader@example.com");
    expect(() => commentSchema.parse({ postId: "post_1", nickname: "访客", email: "bad", content: "评论" })).toThrow();
  });

  it("限制文章补丁、用户角色与访问路径", () => {
    expect(postPatchSchema.parse({ pinned: true })).toEqual({ pinned: true });
    expect(() => postPatchSchema.parse({ status: "invisible" })).toThrow();
    expect(userSchema.parse({ username: "编辑者", email: "editor@example.com", role: "editor" }).role).toBe("editor");
    expect(() => userSchema.parse({ username: "editor", email: "editor@example.com", role: "root" })).toThrow();
    expect(visitSchema.parse({ path: "/posts/example" }).path).toBe("/posts/example");
    expect(() => visitSchema.parse({ path: "https://attacker.example" })).toThrow();
  });

  it("兼容设置包装对象并保持标量值", () => {
    expect(settingsSchema.parse({ settings: { defaultVolume: 0.7, playerEnabled: true } })).toEqual({ settings: { defaultVolume: 0.7, playerEnabled: true } });
    expect(settingsSchema.parse({ siteName: "星屿日志" })).toEqual({ siteName: "星屿日志" });
  });
});
