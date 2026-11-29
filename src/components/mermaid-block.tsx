"use client";

import { useEffect, useId, useState } from "react";

let mermaidInitialized = false;

/**
 * 渲染 Mermaid 代码块为 SVG。
 * - 动态 import mermaid，只在页面出现 mermaid 图时才加载，不影响首屏。
 * - 渲染失败时回退显示源码，保证文章可读性。
 * - 同一页面多个图各自使用唯一 id，互不干扰。
 */
export function MermaidBlock({ chart }: { chart: string }) {
  // useId 含冒号（如 :r0:），mermaid 的 id 不允许，清洗一下
  const safeId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setSvg("");

    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        if (!mermaidInitialized) {
          const isDark =
            typeof document !== "undefined" &&
            (document.documentElement.classList.contains("dark") ||
              matchMedia("(prefers-color-scheme: dark)").matches);
          mermaid.initialize({
            startOnLoad: false,
            theme: isDark ? "dark" : "default",
            securityLevel: "strict",
            fontFamily: "inherit",
          });
          mermaidInitialized = true;
        }
        const { svg } = await mermaid.render(`mmd-${safeId}`, chart);
        if (!cancelled) setSvg(svg);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chart, safeId]);

  if (error) {
    return (
      <div className="not-prose my-4 overflow-x-auto rounded-lg border border-red-400/30 bg-red-500/5 p-3">
        <p className="mb-2 text-xs text-red-300">Mermaid 图渲染失败：{error}</p>
        <pre className="text-xs text-white/70">
          <code>{chart}</code>
        </pre>
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="my-4 rounded-lg border border-white/10 bg-white/5 p-6 text-center text-sm text-white/40">
        正在渲染架构图…
      </div>
    );
  }

  return (
    <div
      className="mermaid-diagram not-prose my-6 overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
