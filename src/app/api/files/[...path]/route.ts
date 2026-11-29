import { NextRequest, NextResponse } from "next/server";
import { ApiError, fail, requestIdFor } from "@/lib/api";
import { isLocalStorage, readLocalUpload } from "@/lib/storage";
import { getSetting } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { assertPostReadable } from "@/lib/post-visibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, context: Context) {
  const requestId = requestIdFor(request);
  try {
    const { path: segments } = await context.params;
    if (!segments?.length || segments.length > 8) throw new ApiError(400, "文件路径不正确");
    const attachment = await prisma.attachment.findFirst({ where: { url: request.nextUrl.pathname }, select: { id: true, post: { select: { id: true, authorId: true, status: true, deletedAt: true, publishedAt: true, unpublishAt: true, visibility: true } } } });
    if (attachment) await assertPostReadable(attachment.post, await getSession());
    const cdn = (await getSetting("mediaCdnDomain")).replace(/\/$/, "");
    if (!attachment && cdn && request.nextUrl.searchParams.get("direct") !== "1") {
      const target = new URL(`${cdn}${request.nextUrl.pathname}${request.nextUrl.search}`);
      if (target.origin !== request.nextUrl.origin) return NextResponse.redirect(target, 302);
    }
    if (!isLocalStorage()) throw new ApiError(404, "文件不存在");
    const { bytes, contentType } = await readLocalUpload(segments.join("/"));
    const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
    let body = new Uint8Array(bytes);
    let status = 200;
    const headers: Record<string, string> = {
      "Content-Type": contentType, "Accept-Ranges": "bytes", "Cache-Control": attachment ? "private, no-store" : "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "x-request-id": requestId,
    };
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Math.min(Number(range[2]), bytes.byteLength - 1) : bytes.byteLength - 1;
      if (start >= bytes.byteLength || end < start) return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.byteLength}` } });
      body = bytes.slice(start, end + 1); status = 206;
      headers["Content-Range"] = `bytes ${start}-${end}/${bytes.byteLength}`;
    }
    headers["Content-Length"] = String(body.byteLength);
    return new NextResponse(body, { status, headers });
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return fail(new ApiError(404, "文件不存在"), requestId);
    return fail(error, requestId);
  }
}

export const HEAD = GET;
