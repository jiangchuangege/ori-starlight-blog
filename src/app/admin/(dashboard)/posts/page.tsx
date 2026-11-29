import { Suspense } from "react";
import { PostsManager } from "@/components/admin/PostsManager";

export const metadata = { title: "文章管理 · Ori Starlight" };
export default function PostsPage() { return <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-white" />}><PostsManager /></Suspense>; }
