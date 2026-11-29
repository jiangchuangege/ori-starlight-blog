import { markdownTemplate } from "@/lib/md-import";

export const runtime = "nodejs";

export async function GET() {
  return new Response(markdownTemplate, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": 'attachment; filename="post-template.md"',
      "Cache-Control": "public, max-age=86400",
    },
  });
}
