"use client";

import { useMemo, useState } from "react";
import { BookOpen, ChevronDown, Copy, Check, Search, X } from "lucide-react";
import { allHelpSections } from "@/lib/help-content";
import { Markdown } from "@/components/markdown";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } }}
      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500 transition hover:border-violet-300 hover:text-violet-700"
      aria-label="复制示例"
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

export function HelpCenter() {
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(allHelpSections.map((s, i) => [s.id, i < 3])));
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLocaleLowerCase();
  const sections = useMemo(() => {
    if (!keyword) return allHelpSections;
    return allHelpSections.flatMap((section) => {
      if (`${section.title} ${section.intro || ""}`.toLocaleLowerCase().includes(keyword)) return [section];
      const items = section.items.filter((item) => [item.title, item.body, item.code, item.render].filter(Boolean).join(" ").toLocaleLowerCase().includes(keyword));
      return items.length ? [{ ...section, items }] : [];
    });
  }, [keyword]);
  const resultCount = sections.reduce((sum, section) => sum + section.items.length, 0);
  const toggle = (id: string) => setOpen((cur) => ({ ...cur, [id]: !cur[id] }));
  const setAll = (value: boolean) => setOpen(Object.fromEntries(allHelpSections.map((section) => [section.id, value])));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-500"><BookOpen className="h-3.5 w-3.5" />帮助中心</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-800 sm:text-3xl">如何写博客 · 完整手册</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">写作、真实 Markdown 渲染、导入、背景、回收站、权限与运维。界面能力、仅 API 能力和未实现边界分别标明。</p>
        </div>
        <p className="max-w-xs text-xs leading-5 text-slate-500">同一套规则随项目根目录 <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">README.md</code> 与本页一并交付。</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label htmlFor="help-search" className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700"><Search className="h-4 w-4 text-violet-500" />搜索帮助</label>
        <div className="relative">
          <input id="help-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、规则、API、路径或 Markdown 示例…" className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-4 pr-11 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-300 focus:bg-white focus:ring-2 focus:ring-violet-100" />
          {query && <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="清除帮助搜索"><X className="h-4 w-4" /></button>}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500" aria-live="polite">{keyword ? `找到 ${sections.length} 个主题、${resultCount} 条匹配内容，已自动展开。` : `共 ${allHelpSections.length} 个主题，可折叠浏览或搜索全部正文与示例。`}</p>
          {!keyword && <div className="flex gap-2"><button type="button" onClick={() => setAll(true)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:border-violet-200 hover:text-violet-700">全部展开</button><button type="button" onClick={() => setAll(false)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:border-violet-200 hover:text-violet-700">全部收起</button></div>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 max-h-[calc(100vh-8rem)] space-y-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-sm" aria-label="帮助目录">
            {sections.map((section) => (
              <a key={section.id} href={`#${section.id}`} className="block rounded-lg px-3 py-2 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700">{section.title}</a>
            ))}
          </nav>
        </aside>

        <div className="space-y-4">
          {!sections.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center"><Search className="mx-auto h-8 w-8 text-slate-300" /><h2 className="mt-4 text-base font-semibold text-slate-700">没有匹配的帮助内容</h2><p className="mt-2 text-sm text-slate-500">试试“回收站”“自动保存”“导入”或“二维码”。</p><button type="button" onClick={() => setQuery("")} className="mt-5 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700">清除搜索</button></div>}
          {sections.map((section) => {
            const isOpen = keyword ? true : !!open[section.id];
            return (
              <section key={section.id} id={section.id} className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button type="button" onClick={() => { if (!keyword) toggle(section.id); }} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50" aria-expanded={isOpen} aria-disabled={Boolean(keyword)}>
                  <span className="flex items-center gap-3">
                    <span className="h-7 w-1 rounded-full bg-gradient-to-b from-violet-400 to-indigo-500" />
                    <span>
                      <span className="block text-base font-semibold text-slate-800">{section.title}</span>
                      {section.intro && <span className="mt-0.5 block text-xs text-slate-400">{section.intro}</span>}
                    </span>
                  </span>
                  {!keyword && <ChevronDown className={`h-5 w-5 shrink-0 text-slate-400 transition ${isOpen ? "rotate-180" : ""}`} />}
                </button>
                {isOpen && (
                  <div className="border-t border-slate-100 px-5 py-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {section.items.map((item, idx) => (
                        <div key={`${section.id}-${idx}`} className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                          <div className="mb-1.5 flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-700">{item.title}</h3>
                            {item.code && <CopyButton text={item.code} />}
                          </div>
                          {item.body && <p className="text-xs leading-6 text-slate-500">{item.body}</p>}
                          {item.code && (
                            <div className="mt-2 space-y-2">
                              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-[11px] leading-5 text-slate-100"><code>{item.code}</code></pre>
                              {item.render && <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500">渲染：{item.render}</p>}
                              {section.id === "markdown-cheatsheet" && (
                                <div className="rounded-lg border border-slate-200 bg-white p-3">
                                  <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">实时渲染</p>
                                  <div className="prose-anime prose-anime-light text-xs"><Markdown content={item.code} fontSize={12} /></div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
