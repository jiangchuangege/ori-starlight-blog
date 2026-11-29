import { NextRequest, NextResponse } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createSignedUploadUrl, readLocalUpload } from "@/lib/storage";
import { assertPostReadable } from "@/lib/post-visibility";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const attachment = await prisma.attachment.findUnique({ where: { id }, include: { post: true } });
  if (!attachment) return NextResponse.json({ message: "附件不存在" }, { status: 404 });
  try {
    await assertPostReadable(attachment.post, await getSession());
    if (!attachment.url.startsWith("/api/files/")) {
      const signedUrl = await createSignedUploadUrl(attachment.url, attachment.name);
      await prisma.attachment.update({ where: { id }, data: { downloads: { increment: 1 } } });
      return NextResponse.redirect(signedUrl || attachment.url, { status: 302, headers: { "Cache-Control": "private, no-store" } });
    }
    const key = attachment.url.slice("/api/files/".length).split("/").map(decodeURIComponent).join("/");
    const { bytes, contentType } = await readLocalUpload(key);
    await prisma.attachment.update({ where: { id }, data: { downloads: { increment: 1 } } });
    const fallback = attachment.name.replace(/[^\w.-]/g, "_").slice(0, 100) || "attachment";
    return new NextResponse(new Uint8Array(bytes), { headers: { "Content-Type": contentType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(attachment.name)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof ApiError) return NextResponse.json({ code: error.code, message: error.message, data: null }, { status: error.status });
    throw error;
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleApi(request, async (requestId) => ok({ downloadUrl: `/api/v1/attachments/${(await context.params).id}/download` }, { requestId }));
}
