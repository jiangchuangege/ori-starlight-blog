import { Suspense } from "react";
import { MusicManager } from "@/components/admin/MusicManager";

export const metadata = { title: "音乐管理 · Ori Starlight" };
export default function MusicPage() { return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><MusicManager /></Suspense>; }
