import { describe, expect, it } from "vitest";
import { isVideoUrl, shareImageUrl } from "../../src/lib/cover-media";

describe("封面媒体类型判断 isVideoUrl", () => {
  it("识别常见视频扩展名（含查询串/哈希）", () => {
    expect(isVideoUrl("https://cdn.example.com/a.mp4")).toBe(true);
    expect(isVideoUrl("https://cdn.example.com/a.webm?v=2")).toBe(true);
    expect(isVideoUrl("https://cdn.example.com/a.ogv#t=1")).toBe(true);
    expect(isVideoUrl("/api/files/2026/01/abc.mov")).toBe(true);
    expect(isVideoUrl("https://cdn.example.com/a.MP4")).toBe(true);
  });

  it("静态图与动图都不算视频（走 <img>，动图由浏览器原生播放）", () => {
    expect(isVideoUrl("https://cdn.example.com/a.jpg")).toBe(false);
    expect(isVideoUrl("https://cdn.example.com/a.png")).toBe(false);
    expect(isVideoUrl("https://cdn.example.com/a.gif")).toBe(false);
    expect(isVideoUrl("https://cdn.example.com/a.webp")).toBe(false);
    expect(isVideoUrl("/images/poster.jpg")).toBe(false);
  });

  it("空值与无扩展名安全返回 false", () => {
    expect(isVideoUrl(null)).toBe(false);
    expect(isVideoUrl(undefined)).toBe(false);
    expect(isVideoUrl("")).toBe(false);
    expect(isVideoUrl("https://cdn.example.com/noext")).toBe(false);
  });
});

describe("分享图回退 shareImageUrl", () => {
  it("图片封面直接返回原地址", () => {
    expect(shareImageUrl("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
  });

  it("视频封面回退到默认海报（OG/Twitter 不支持视频）", () => {
    expect(shareImageUrl("https://cdn.example.com/a.mp4")).toBe("/images/poster.jpg");
    expect(shareImageUrl("https://cdn.example.com/a.webm", "/fallback.png")).toBe("/fallback.png");
  });

  it("空封面回退默认海报", () => {
    expect(shareImageUrl(null)).toBe("/images/poster.jpg");
  });
});
