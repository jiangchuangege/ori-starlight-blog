import { expect, test } from "@playwright/test";

test("home renders posts and switches layout", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "星屿日志" })).toBeVisible();
  await expect(page.locator("#latest")).toBeVisible();
  await page.getByRole("button", { name: "列表布局" }).click();
  await expect(page.getByRole("button", { name: "列表布局" })).toHaveClass(/bg-white/);
});

test("music starts only after user interaction and survives navigation", async ({ page }) => {
  await page.goto("/music");
  await page.getByRole("button", { name: /Ori · 森林回声/ }).first().click();
  await expect(page.locator("body")).toContainText("森林回声");
  await page.goto("/about");
  await expect(page.getByRole("button", { name: "展开音乐播放器" })).toBeVisible();
});

test("mobile hides background video and preserves navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("video")).toHaveCount(0);
  await page.getByRole("button", { name: "打开导航" }).click();
  await expect(page.getByRole("banner").getByRole("link", { name: "友人帐" })).toBeVisible();
});

test("admin requires authentication", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("my constellation page requires login", async ({ page }) => {
  await page.goto("/me");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("article page offers favorite and share controls", async ({ page, request }) => {
  const response = await request.get("/api/v1/posts?pageSize=1");
  const body = await response.json();
  const slug = body.data.items[0].slug as string;
  await page.goto(`/posts/${slug}`);
  const favorite = page.getByRole("button", { name: "收藏这篇文章" });
  await favorite.scrollIntoViewIfNeeded();
  await expect(favorite).toBeVisible();
  await expect(page.getByRole("button", { name: "复制链接" })).toBeVisible();
});
