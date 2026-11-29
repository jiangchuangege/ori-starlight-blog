import { Suspense } from "react";
import { CommentsManager } from "@/components/admin/CommentsManager";

export const metadata = { title: "评论管理 · Ori Starlight" };
export default function CommentsPage() { return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><CommentsManager /></Suspense>; }
