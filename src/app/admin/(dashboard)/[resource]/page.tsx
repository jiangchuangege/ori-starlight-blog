import { Suspense } from "react";
import { notFound } from "next/navigation";
import { GenericResourceManager } from "@/components/admin/GenericResourceManager";
import { getResourceConfig, resourceConfigs, resourceSlugs } from "@/components/admin/resourceConfigs";
import { requireRole } from "@/lib/auth";

export function generateStaticParams() { return resourceSlugs.map((resource) => ({ resource })); }
export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  const config = getResourceConfig(resource);
  return { title: `${config?.title || "资源管理"} · Ori Starlight` };
}
export default async function GenericResourcePage({ params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  await requireRole(["subscribers", "notifications", "series", "redirects", "reports", "tasks", "comment-policy"].includes(resource) ? "admin" : "editor");
  const config = getResourceConfig(resource);
  if (!config) notFound();
  return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><GenericResourceManager config={resourceConfigs[config.slug]} /></Suspense>;
}
