"use client";

import { markdownCheatsheet } from "@/lib/help-content";
import { Markdown } from "@/components/markdown";

export function MarkdownCheatsheet({ onInsert }: { onInsert?: (code: string) => void }) {
  return (
    <div className="max-h-[70vh] overflow-y-auto pr-1">
      <p className="mb-3 text-xs leading-6 text-slate-500">常用 Markdown 语法速查，右侧为实时渲染效果。点击「插入」可把示例放进正文再修改。</p>
      <div className="grid gap-3 md:grid-cols-2">
        {markdownCheatsheet.items.map((item, idx) => (
          <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-slate-700">{item.title}</h4>
              {onInsert && item.code && (
                <button type="button" onClick={() => onInsert(item.code!)} className="rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] text-violet-700 transition hover:bg-violet-100">插入</button>
              )}
            </div>
            {item.code && (
              <pre className="mb-2 overflow-x-auto rounded-lg bg-slate-900 p-2.5 text-[11px] leading-5 text-slate-100"><code>{item.code}</code></pre>
            )}
            {item.code && (
              <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5">
                <div className="prose-anime prose-anime-light text-xs"><Markdown content={item.code} fontSize={12} /></div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
