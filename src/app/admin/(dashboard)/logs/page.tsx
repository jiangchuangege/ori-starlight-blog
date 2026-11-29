import { LogsManager } from "@/components/admin/LogsManager";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "审计日志 · Ori Starlight" };
export default async function LogsPage() {
  await requireRole("admin");
  return <LogsManager />;
}
