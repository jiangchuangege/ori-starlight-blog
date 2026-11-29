import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";

export function PageHero({ eyebrow, title, description, children, center = false }: { eyebrow: string; title: string; description?: string; children?: React.ReactNode; center?: boolean }) {
  return <header className={`section-shell pb-12 pt-36 md:pb-16 md:pt-44 ${center ? "text-center" : ""}`}><nav className="mb-8 flex items-center gap-2 text-[11px] text-white/35" aria-label="面包屑"><Link href="/" className="flex items-center gap-1 hover:text-white"><Home size={12} />首页</Link><ChevronRight size={11} /><span className="text-white/60">{title}</span></nav><p className={`eyebrow ${center ? "justify-center" : ""}`}>{eyebrow}</p><h1 className="page-title">{title}</h1>{description && <p className={`page-subtitle ${center ? "mx-auto" : ""}`}>{description}</p>}{children}</header>;
}
