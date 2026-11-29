import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata = { title: "管理登录 · Ori Starlight" };

export default async function AdminLoginPage() {
  const session = await getSession();
  if (session && session.status === "active" && ["admin", "editor"].includes(session.role)) redirect("/admin");
  return <Suspense fallback={<div className="min-h-screen bg-slate-950" />}><LoginForm /></Suspense>;
}
