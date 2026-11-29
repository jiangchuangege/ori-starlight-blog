import { NextRequest } from "next/server";
import { handleApi, ok } from "@/lib/api";
import { resolvePostRedirect } from "@/lib/posts";

export async function GET(request: NextRequest, context: { params: Promise<{ slug: string }> }) {
  return handleApi(request, async (requestId) => {
    const slug = decodeURIComponent((await context.params).slug);
    const redirected = await resolvePostRedirect(slug);
    const now = new Date();
    const available = redirected?.post.status === "published" && !redirected.post.deletedAt && redirected.post.visibility !== "private" && Boolean(redirected.post.publishedAt && redirected.post.publishedAt <= now) && (!redirected.post.unpublishAt || redirected.post.unpublishAt > now);
    return ok({ slug: available && redirected.post.slug !== slug ? redirected.post.slug : null }, { requestId, cache: "none" });
  });
}
