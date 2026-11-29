import { NextRequest } from "next/server";
import { handleApi, ok } from "@/lib/api";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    let database = { status: "up", latencyMs: 0 };
    const started = Date.now();
    try { await prisma.setting.count(); database = { status: "up", latencyMs: Date.now() - started }; }
    catch { database = { status: "down", latencyMs: Date.now() - started }; }
    return ok({
      status: database.status === "up" ? "ok" : "degraded",
      database,
      environment: process.env.NODE_ENV || "development",
      runtime: "nodejs",
      version: "1.0.0",
      uptime: Math.floor(process.uptime()),
    }, { requestId, status: database.status === "up" ? 200 : 503 });
  });
}
