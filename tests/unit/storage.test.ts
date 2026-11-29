import { afterEach, describe, expect, it, vi } from "vitest";
import { createSignedUploadUrl, localPathFor, matchesMagic, validateUpload, validateUploadMeta } from "../../src/lib/storage";

afterEach(() => vi.unstubAllEnvs());

describe("上传验证与路径安全", () => {
  it("检查常见文件魔数", () => {
    expect(matchesMagic(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png")).toBe(true);
    expect(matchesMagic(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(matchesMagic(new TextEncoder().encode("RIFF....WEBP"), "image/webp")).toBe(true);
    expect(matchesMagic(new TextEncoder().encode("plain text"), "image/png")).toBe(false);
  });

  it("拒绝路径穿越", () => {
    expect(() => localPathFor("../outside.png")).toThrow("文件路径不安全");
    expect(() => localPathFor("2026/01/../outside.png")).toThrow("文件路径不安全");
    expect(localPathFor("2026/01/photo.png")).toContain("photo.png");
  });

  it("校验 MIME、扩展名、大小和真实内容", async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = new File([bytes], "pixel.png", { type: "image/png" });
    const result = await validateUpload(file);
    expect(result.type).toBe("image");
    expect(result.extension).toBe("png");
    await expect(validateUpload(new File([bytes], "pixel.jpg", { type: "image/png" }))).rejects.toThrow("扩展名");
    await expect(validateUpload(new File([new TextEncoder().encode("bad")], "pixel.png", { type: "image/png" }))).rejects.toThrow("内容");
    await expect(validateUpload(new File(["<svg></svg>"], "icon.svg", { type: "image/svg+xml" }))).rejects.toThrow("不支持");
  });

  it("validateUploadMeta 不读取字节即可校验类型/扩展名/大小", () => {
    expect(validateUploadMeta("clip.mp4", "video/mp4", 50 * 1024 * 1024)).toMatchObject({ type: "video", extension: "mp4" });
    expect(validateUploadMeta("song.mp3", "audio/mp3", 1024)).toMatchObject({ type: "audio", mimeType: "audio/mpeg" });
    expect(() => validateUploadMeta("big.mp4", "video/mp4", 201 * 1024 * 1024)).toThrow("不能超过");
    expect(() => validateUploadMeta("clip.png", "video/mp4", 1024)).toThrow("扩展名");
    expect(() => validateUploadMeta("icon.svg", "image/svg+xml", 1024)).toThrow("不支持");
    expect(() => validateUploadMeta("empty.mp4", "video/mp4", 0)).toThrow("空文件");
  });

  it("为当前 bucket 的附件生成两分钟签名下载地址", async () => {
    vi.stubEnv("STORAGE_DRIVER", "s3");
    vi.stubEnv("S3_BUCKET", "private-blog-test");
    vi.stubEnv("S3_REGION", "ap-southeast-1");
    vi.stubEnv("S3_ACCESS_KEY_ID", "test-access-key");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret-key");
    vi.stubEnv("S3_PUBLIC_URL", "");
    vi.stubEnv("S3_ENDPOINT", "");
    const source = "https://private-blog-test.s3.ap-southeast-1.amazonaws.com/2026/11/protected.txt";
    const signed = await createSignedUploadUrl(source, "受保护附件.txt");
    expect(signed).toBeTruthy();
    const url = new URL(signed!);
    expect(url.origin).toBe("https://private-blog-test.s3.ap-southeast-1.amazonaws.com");
    expect(url.pathname).toBe("/2026/11/protected.txt");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("120");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(url.searchParams.get("response-content-disposition")).toContain("attachment");
    await expect(createSignedUploadUrl("https://example.com/unrelated.txt", "other.txt")).resolves.toBeNull();
  });
});
