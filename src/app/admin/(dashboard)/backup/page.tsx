import { BackupManager } from "@/components/admin/BackupManager";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "数据备份 · Ori Starlight" };
export default async function BackupPage() {
  await requireRole("admin");
  return <BackupManager />;
}
