import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";
import { ToastProvider } from "@/components/admin/ui";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/admin/login");
  if (session.status !== "active") redirect("/admin/login?reason=disabled");
  if (session.role !== "admin" && session.role !== "editor") redirect("/");

  return (
    <ToastProvider>
      <AdminShell user={session}>{children}</AdminShell>
    </ToastProvider>
  );
}
