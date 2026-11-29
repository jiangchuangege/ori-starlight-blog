import { describe, expect, it } from "vitest";
import { assertSameOrigin, passwordStrengthError, rateLimit, redactLog, sanitizePlainText } from "../../src/lib/security";

describe("安全工具", () => {
  it("清理纯文本并限制长度", () => {
    expect(sanitizePlainText("  <b>你好</b>\u0000\r\n世界  ")).toBe("你好\n世界");
    expect(sanitizePlainText("abcdef", 3)).toBe("abc");
  });

  it("执行密码强度校验", () => {
    expect(passwordStrengthError("short")).toBeTruthy();
    expect(passwordStrengthError("onlylowercase_123456")).toBeTruthy();
    expect(passwordStrengthError("ChangeMe_123456")).toBeNull();
  });

  it("脱敏日志中的密钥与嵌套凭据", () => {
    expect(redactLog({ password: "secret", nested: { accessToken: "token", safe: "visible" } })).toEqual({ password: "[redacted]", nested: { accessToken: "[redacted]", safe: "visible" } });
  });

  it("实现窗口限流", async () => {
    const key = `test-${crypto.randomUUID()}`;
    expect((await rateLimit(key, 2, 1000)).allowed).toBe(true);
    expect((await rateLimit(key, 2, 1000)).allowed).toBe(true);
    expect((await rateLimit(key, 2, 1000)).allowed).toBe(false);
  });

  it("接受同源写请求并拒绝跨站来源", () => {
    const same = new Request("http://localhost:3000/api/v1/posts", { method: "POST", headers: { host: "localhost:3000", origin: "http://localhost:3000" } });
    expect(() => assertSameOrigin(same)).not.toThrow();
    const cross = new Request("http://localhost:3000/api/v1/posts", { method: "POST", headers: { host: "localhost:3000", origin: "https://attacker.example" } });
    expect(() => assertSameOrigin(cross)).toThrow("请求来源不受信任");
  });
});
