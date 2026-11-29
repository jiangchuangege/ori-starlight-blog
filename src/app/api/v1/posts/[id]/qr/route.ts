import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { getSession } from "@/lib/auth";
import { findPost } from "@/lib/posts";
import { assertPostReadable } from "@/lib/post-visibility";
import { getSetting } from "@/lib/settings";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const post = await findPost((await context.params).id);
    await assertPostReadable(post, await getSession());
    const configured = await getSetting("siteUrl");
    const origin = configured ? new URL(configured).origin : request.nextUrl.origin;
    const svg = await QRCode.toString(`${origin}/posts/${encodeURIComponent(post.slug)}`, { type: "svg", errorCorrectionLevel: "M", margin: 2, width: 512, color: { dark: "#312e81", light: "#ffffff" } });
    return new NextResponse(svg, { headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Content-Disposition": `inline; filename="${post.slug}-qr.svg"`, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse("文章不存在或当前不可访问", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}
