import { NextRequest } from "next/server";
import { handleApi, ok, readJson } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { getAllSettings, getPublicSettings, updateSettings } from "@/lib/settings";
import { assertSameOrigin } from "@/lib/security";
import { writeAudit } from "@/lib/audit";
import { parse, settingsSchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    if (request.nextUrl.searchParams.get("public") === "true") return ok(await getPublicSettings(), { requestId, cache: "public" });
    await requireRole("admin");
    const settings = await getAllSettings();
    for (const key of Object.keys(settings)) if (/ClientSecret$/.test(key) || key === "commentWebhookSecret") settings[key] = settings[key] ? "••••••••••••" : "";
    return ok(settings, { requestId });
  });
}

async function update(request: NextRequest) {
  return handleApi(request, async (requestId) => {
    assertSameOrigin(request);
    const user = await requireRole("admin");
    const parsed = parse(settingsSchema, await readJson(request));
    const values = "settings" in parsed && parsed.settings && typeof parsed.settings === "object"
      ? parsed.settings
      : parsed as Record<string, string | number | boolean>;
    for (const [key, value] of Object.entries(values)) if (value === "••••••••••••") delete values[key];
    const settings = await updateSettings(values);
    await writeAudit({ action: "settings.update", targetType: "Setting", detail: { keys: Object.keys(values) }, user, request });
    return ok(settings, { requestId });
  });
}

export const PUT = update;
export const PATCH = update;
