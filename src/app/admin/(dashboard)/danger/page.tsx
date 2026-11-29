import { DangerManager } from "@/components/admin/DangerManager";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "危险操作 · Ori Starlight" };

export default async function DangerPage() {
  await requireRole("admin");
  return <DangerManager />;
}
