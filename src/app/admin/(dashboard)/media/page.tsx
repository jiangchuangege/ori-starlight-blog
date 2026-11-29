import { Suspense } from "react";
import { MediaManager } from "@/components/admin/MediaManager";

export const metadata = { title: "媒体库 · Ori Starlight" };
export default function MediaPage() { return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><MediaManager /></Suspense>; }
