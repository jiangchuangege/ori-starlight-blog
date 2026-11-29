"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return null;
  const pages = Array.from(new Set([1, page - 1, page, page + 1, totalPages].filter((value) => value >= 1 && value <= totalPages)));
  return <nav className="mt-10 flex items-center justify-center gap-2" aria-label="分页">
    <button disabled={page <= 1} onClick={() => onChange(page - 1)} className="ghost-button !px-3" aria-label="上一页"><ChevronLeft size={16} /></button>
    {pages.map((value, index) => <span key={value} className="flex items-center gap-2">{index > 0 && value - pages[index - 1] > 1 && <span className="text-white/30">···</span>}<button onClick={() => onChange(value)} aria-current={value === page ? "page" : undefined} className={`h-10 w-10 rounded-full text-sm transition ${value === page ? "bg-violet-500 text-white shadow-lg shadow-violet-500/25" : "border border-white/10 bg-white/5 text-white/55 hover:bg-white/10 hover:text-white"}`}>{value}</button></span>)}
    <button disabled={page >= totalPages} onClick={() => onChange(page + 1)} className="ghost-button !px-3" aria-label="下一页"><ChevronRight size={16} /></button>
  </nav>;
}
