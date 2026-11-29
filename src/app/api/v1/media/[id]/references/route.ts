import { NextRequest } from "next/server";
import { ApiError, handleApi, ok } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findMediaReferences } from "@/lib/media-references";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return handleApi(request, async (requestId) => {
    await requireRole("editor");
    const media = await prisma.media.findUnique({ where: { id: (await context.params).id }, select: { id: true, url: true, originalName: true } });
    if (!media) throw new ApiError(404, "媒体文件不存在");
    const references = await findMediaReferences(media.url);
    return ok({ media, references, count: references.length }, { requestId });
  });
}
