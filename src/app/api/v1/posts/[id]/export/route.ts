import { NextRequest, NextResponse } from "next/server";
import { ApiError, handleApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/security";
import { writeAudit } from "@/lib/audit";
import { findPost } from "@/lib/posts";

type Context = { params: Promise<{ id: string }> };

function fmDate(d: Date | null | undefined) {
  if (!d) return "";
  return new Date(d).toISOString().slice(0, 10);
}
function yamlEscape(value: string) {
  if (/[:#\[\]{}&*!|>'"%@`]/.test(value) || /^\s|\s$/.test(value)) return JSON.stringify(value);
  return value;
}

export async function GET(request: NextRequest, context: Context) {
  return handleApi(request, async () => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    const post = await findPost((await context.params).id);
    if (user.role === "editor" && post.authorId !== user.id) throw new ApiError(403, "只能导出自己创建的文章");

    const lines: string[] = ["---"];
    lines.push(`title: ${yamlEscape(post.title)}`);
    lines.push(`slug: ${post.slug}`);
    if (post.publishedAt || post.createdAt) lines.push(`date: ${fmDate(post.publishedAt || post.createdAt)}`);
    if (post.tags?.length) {
      lines.push("tags:");
      post.tags.forEach((t) => lines.push(`  - ${yamlEscape(t.tag.name)}`));
    }
    if (post.category) {
      lines.push("categories:");
      lines.push(`  - ${yamlEscape(post.category.name)}`);
    }
    if (post.cover) lines.push(`cover: ${post.cover}`);
    if (post.excerpt) lines.push(`excerpt: ${yamlEscape(post.excerpt)}`);
    if (post.seoTitle) lines.push(`seoTitle: ${yamlEscape(post.seoTitle)}`);
    if (post.seoDescription) lines.push(`seoDescription: ${yamlEscape(post.seoDescription)}`);
    lines.push(`pinned: ${post.pinned ? "true" : "false"}`);
    lines.push(`draft: ${post.status === "draft" ? "true" : "false"}`);
    lines.push(`status: ${post.status}`);
    lines.push("---");
    lines.push("");
    lines.push(post.content || "");

    const body = lines.join("\n");
    const fileName = `${post.slug || post.id}.md`;
    await writeAudit({ action: "post.export", targetType: "Post", targetId: post.id, detail: { title: post.title, slug: post.slug, file: fileName }, user, request });

    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(fileName)}"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
