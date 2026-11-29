import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { UsersManager } from "@/components/admin/UsersManager";

export const metadata = { title: "用户与权限 · Ori Starlight" };
export default async function UsersPage() {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/admin");
  return <UsersManager />;
}
