import Link from "next/link";
import { ArrowRight, FileCheck2, ShieldCheck } from "lucide-react";

export type LegalSection = { id: string; title: string; paragraphs: string[]; bullets?: string[] };

export function LegalDocument({ updated, updatedISO, summary, sections }: { updated: string; updatedISO: string; summary: string; sections: LegalSection[] }) {
  return <div className="section-shell grid max-w-6xl items-start gap-8 lg:grid-cols-[220px_1fr]">
    <aside className="glass-panel rounded-[24px] p-5 lg:sticky lg:top-24" aria-label="文档导航">
      <div className="flex items-center gap-2 border-b border-white/[.07] pb-4 text-xs text-white/65"><FileCheck2 size={15} className="text-cyan-200" />本页目录</div>
      <nav className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-1" aria-label="章节导航">{sections.map((section, index) => <a key={section.id} href={`#${section.id}`} className="flex gap-2 text-[11px] leading-5 text-white/35 transition hover:text-violet-200"><span className="text-white/15">{String(index + 1).padStart(2, "0")}</span>{section.title}</a>)}</nav>
      <div className="mt-5 border-t border-white/[.07] pt-4 text-[10px] leading-5 text-white/30"><ShieldCheck size={14} className="mb-2 text-emerald-200/60" />最后更新<br /><time dateTime={updatedISO}>{updated}</time></div>
    </aside>
    <article className="glass-panel min-w-0 rounded-[28px] p-6 md:p-10">
      <div className="rounded-2xl border border-cyan-200/10 bg-cyan-300/[.045] p-5 text-xs leading-7 text-white/50">{summary}</div>
      <div className="mt-4">{sections.map((section, index) => <section key={section.id} id={section.id} className="scroll-mt-28 border-b border-white/[.06] py-7 last:border-0" aria-labelledby={`${section.id}-title`}>
        <h2 id={`${section.id}-title`} className="flex items-baseline gap-3 font-display text-xl text-white/85"><span className="font-sans text-[10px] font-normal text-violet-300/50">{String(index + 1).padStart(2, "0")}</span>{section.title}</h2>
        <div className="mt-4 space-y-4">{section.paragraphs.map((paragraph) => <p key={paragraph} className="text-sm leading-8 text-white/50">{paragraph}</p>)}</div>
        {section.bullets && <ul className="mt-4 space-y-3 rounded-2xl bg-white/[.025] p-5 pl-10 text-xs leading-7 text-white/45">{section.bullets.map((item) => <li key={item} className="list-disc marker:text-violet-300/45">{item}</li>)}</ul>}
      </section>)}</div>
      <footer className="mt-5 rounded-2xl border border-violet-300/10 bg-violet-400/[.055] p-5"><h2 className="font-display text-lg">还有疑问？</h2><p className="mt-2 text-xs leading-6 text-white/45">可以通过留言板与岛主联系。涉及个人信息导出、更正或删除时，请不要在公开留言中填写完整邮箱或敏感信息，我们会通过安全方式进一步核验。</p><div className="mt-4 flex flex-wrap gap-4 text-xs"><Link href="/guestbook" className="flex items-center gap-1 text-violet-200/70 hover:text-violet-100">前往留言板<ArrowRight size={12} /></Link><Link href="/privacy" className="text-cyan-200/60 hover:text-cyan-100">隐私政策</Link><Link href="/terms" className="text-cyan-200/60 hover:text-cyan-100">用户协议</Link></div></footer>
    </article>
  </div>;
}
