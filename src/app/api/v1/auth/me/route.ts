import { NextRequest } from "next/server";
import { handleApi, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => ok(await requireUser(), { requestId }));
}
