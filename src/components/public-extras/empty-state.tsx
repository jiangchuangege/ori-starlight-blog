import Link from "next/link";
import { ArrowRight, Sparkles, type LucideIcon } from "lucide-react";

export function EmptyState({
  title,
  description,
  icon: Icon = Sparkles,
  action,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: { href: string; label: string };
}) {
  return (
    <div className="glass-panel relative overflow-hidden rounded-[28px] px-6 py-16 text-center md:py-20">
      <div className="absolute left-1/2 top-0 h-32 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-500/15 blur-3xl" />
      <div className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-violet-300/15 bg-violet-400/10 text-violet-200">
        <Icon size={24} aria-hidden="true" />
      </div>
      <h2 className="relative mt-5 font-display text-xl text-white/90">{title}</h2>
      <p className="relative mx-auto mt-3 max-w-md text-xs leading-6 text-white/45">{description}</p>
      {action && (
        <Link href={action.href} className="ghost-button relative mt-6 !px-5 !py-2.5 !text-xs">
          {action.label}<ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
