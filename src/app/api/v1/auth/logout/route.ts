import { NextRequest } from "next/server";
import { handleApi, ok } from "@/lib/api";
import { clearSession, getSession } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { assertSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await getSession();
    if (user) await writeAudit({ action: "auth.logout", targetType: "User", targetId: user.id, user, request });
    await clearSession();
    return ok({ loggedOut: true }, { requestId });
  });
}
