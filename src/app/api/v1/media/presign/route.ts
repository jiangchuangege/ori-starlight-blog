import { NextRequest } from "next/server";
import { ApiError, handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createPresignedUpload } from "@/lib/storage";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";

export const runtime = "nodejs";

// Issue a presigned PUT URL so the browser can upload a large file directly to
// object storage, bypassing the function runtime's request-body cap (~10 MB).
// Only metadata is exchanged here; the bytes never touch this server.
export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("editor");
    await enforceRateLimit(`upload:${user.id}`, 60, 10 * 60_000);
    const body = await readJson<{ fileName?: string; mimeType?: string; size?: number }>(request);
    const fileName = (body.fileName || "").trim();
    const mimeType = (body.mimeType || "").trim();
    const size = Number(body.size);
    if (!fileName || !mimeType || !Number.isFinite(size) || size <= 0) throw new ApiError(400, "参数不完整");
    const presigned = await createPresignedUpload(fileName, mimeType, size);
    if (!presigned) return ok({ direct: false }, { requestId });
    return ok({ direct: true, ...presigned }, { requestId });
  });
}
