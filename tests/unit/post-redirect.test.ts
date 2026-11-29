import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../../src/middleware";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("旧文章 Slug 重定向", () => {
  it("返回精确 301 并保留查询参数", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { slug: "new-slug" } }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await middleware(new NextRequest("http://localhost:3000/posts/old-slug?from=share"));
    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("http://localhost:3000/posts/new-slug?from=share");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(String(fetchMock.mock.calls[0][0])).toBe("http://localhost:3000/api/v1/post-redirects/old-slug");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  });

  it("没有映射时继续渲染当前文章", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { slug: null } }), { status: 200 })));
    const response = await middleware(new NextRequest("http://localhost:3000/posts/current-slug"));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
