import type { Metadata } from "next";
import { ReviewManager } from "@/components/admin/ReviewManager";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "多作者审核 · Ori Starlight" };
export default async function ReviewPage() {
  await requireRole("admin");
  return <ReviewManager />;
}
