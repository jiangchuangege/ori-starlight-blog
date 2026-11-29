import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function ServerPagination({ page, totalPages, basePath, query = {} }: { page: number; totalPages: number; basePath: string; query?: Record<string, string> }) {
  if (totalPages <= 1) return null;
  const href = (value: number) => { const params = new URLSearchParams({ ...query, page: String(value) }); return `${basePath}?${params}`; };
  return <nav className="mt-10 flex items-center justify-center gap-3" aria-label="分页"><Link scroll={true} href={href(Math.max(1, page - 1))} aria-disabled={page <= 1} className={`ghost-button !px-4 ${page <= 1 ? "pointer-events-none opacity-30" : ""}`}><ChevronLeft size={15} />上一页</Link><span className="text-xs text-white/40">{page} / {totalPages}</span><Link scroll={true} href={href(Math.min(totalPages, page + 1))} aria-disabled={page >= totalPages} className={`ghost-button !px-4 ${page >= totalPages ? "pointer-events-none opacity-30" : ""}`}>下一页<ChevronRight size={15} /></Link></nav>;
}
