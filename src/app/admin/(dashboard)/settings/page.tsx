import { SettingsManager } from "@/components/admin/SettingsManager";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "站点设置 · Ori Starlight" };
export default async function SettingsPage() {
  await requireRole("admin");
  return <SettingsManager />;
}
