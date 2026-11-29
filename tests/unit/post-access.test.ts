import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPostAccessToken, postAccessCookie, validPostAccessToken } from "../../src/lib/post-access";

vi.mock("server-only", () => ({}));

describe("文章密码访问凭证", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-29T08:00:00.000Z"));
    process.env.AUTH_SECRET = "post-access-test-secret";
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.AUTH_SECRET;
  });

  it("签发仅对指定文章有效的两小时凭证", () => {
    const token = createPostAccessToken("post-a");
    expect(validPostAccessToken("post-a", token)).toBe(true);
    expect(validPostAccessToken("post-b", token)).toBe(false);
    expect(postAccessCookie("post-a")).toBe("ori_post_access_post-a");
  });

  it("拒绝过期和篡改的凭证", () => {
    const token = createPostAccessToken("post-a");
    vi.advanceTimersByTime(2 * 60 * 60 * 1000 + 1000);
    expect(validPostAccessToken("post-a", token)).toBe(false);
    expect(validPostAccessToken("post-a", `${token}x`)).toBe(false);
    expect(validPostAccessToken("post-a", "invalid")).toBe(false);
  });
});
