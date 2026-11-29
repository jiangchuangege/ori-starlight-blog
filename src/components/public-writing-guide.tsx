"use client";

import { backgroundGuide, coverFlow, faq, markdownCheatsheet, mdImport, seoGuide, shortcuts, writingGuide } from "@/lib/help-content";
import { Markdown } from "@/components/markdown";

const sections = [writingGuide, markdownCheatsheet, coverFlow, seoGuide, mdImport, backgroundGuide, shortcuts, faq];

export function PublicWritingGuide() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
      <header className="mb-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-400">Writing Guide</p>
        <h1 className="mt-3 text-3xl font-bold text-white sm:text-4xl">如何在本站写作</h1>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-white/70">本站支持 Markdown 创作、文件批量导入、封面与 SEO 配置、定时发布与版本历史。以下是完整写作说明。</p>
      </header>
      <div className="space-y-8">
        {sections.map((section) => (
          <section key={section.id} className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm sm:p-8">
            <h2 className="mb-1 text-xl font-bold text-white">{section.title}</h2>
            {section.intro && <p className="mb-5 text-sm text-white/60">{section.intro}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              {section.items.map((item, idx) => (
                <div key={idx} className="rounded-2xl border border-white/10 bg-black/20 p-4">
                  <h3 className="mb-1 text-sm font-semibold text-white">{item.title}</h3>
                  {item.body && <p className="text-xs leading-6 text-white/60">{item.body}</p>}
                  {item.code && (
                    <div className="mt-2 space-y-2">
                      <pre className="overflow-x-auto rounded-lg bg-slate-900/80 p-3 text-[11px] leading-5 text-slate-100"><code>{item.code}</code></pre>
                      {item.render && <p className="text-[11px] text-white/50">渲染：{item.render}</p>}
                      {section.id === "markdown-cheatsheet" && (
                        <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-white/80">
                          <div className="prose-anime"><Markdown content={item.code} fontSize={12} /></div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
