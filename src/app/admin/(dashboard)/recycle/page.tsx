import { RecycleManager } from "@/components/admin/RecycleManager";
import { requireRole } from "@/lib/auth";

export const metadata = { title: "回收站 · Ori Starlight" };

export default async function RecyclePage() {
  await requireRole("admin");
  return <RecycleManager />;
}
