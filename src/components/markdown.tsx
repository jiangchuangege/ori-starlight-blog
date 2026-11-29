"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, X } from "lucide-react";
import { isValidElement, useMemo, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { headingId } from "./markdown-utils";
import { MermaidBlock } from "./mermaid-block";
import { PostGalleryBlock, type GalleryImage } from "./post-gallery-block";

type GalleryRow = { images: string; title?: string | null };

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function parseImages(raw: string): GalleryImage[] {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((item): item is GalleryImage => Boolean(item) && typeof item.url === "string").map((item) => ({ url: item.url, alt: item.alt, caption: item.caption }));
  } catch {
    return [];
  }
}

export function Markdown({ content, fontSize = 16, galleries = [] }: { content: string; fontSize?: number; galleries?: GalleryRow[] }) {
  const [copied, setCopied] = useState(false);
  const [image, setImage] = useState("");
  // 顺序图库指针：每次内容变化重置，按正文中 ```gallery 出现的顺序依次取 galleries
  const galleryCursor = useRef(0);
  useMemo(() => { galleryCursor.current = 0; }, [content]);

  const headingCount = new Map<string, number>();
  const makeHeading = (level: 2 | 3) => function Heading({ children }: { children?: React.ReactNode }) {
    const base = headingId(textOf(children));
    const count = headingCount.get(base) || 0;
    headingCount.set(base, count + 1);
    const id = count ? `${base}-${count}` : base;
    return level === 2 ? <h2 id={id}>{children}</h2> : <h3 id={id}>{children}</h3>;
  };

  const components: Components = {
    h2: makeHeading(2), h3: makeHeading(3),
    a: ({ href = "", children, ...props }) => <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noopener noreferrer" : undefined} {...props}>{children}</a>,
    img: ({ src = "", alt = "", ...props }) => typeof src === "string" ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src} alt={alt} loading="lazy" onClick={() => setImage(src)} {...props} /></> : null,
    code: ({ className, children, ...props }) => {
      const cls = typeof className === "string" ? className : "";
      if (cls.includes("language-mermaid")) {
        return <MermaidBlock chart={textOf(children).trim()} />;
      }
      if (cls.includes("language-gallery")) {
        const body = textOf(children).trim();
        let index = -1;
        if (body) {
          try {
            const parsed = JSON.parse(body);
            if (parsed && typeof parsed.index === "number") index = parsed.index;
          } catch { /* 非 JSON，按顺序分配 */ }
        }
        if (index < 0) { index = galleryCursor.current; galleryCursor.current += 1; }
        const gallery = galleries[index];
        const images = gallery ? parseImages(gallery.images) : [];
        if (!gallery || !images.length) {
          return <p className="not-prose rounded-lg border border-amber-300/30 bg-amber-300/5 px-3 py-2 text-xs text-amber-200/80">图库 #{index + 1} 不存在或还没有图片，请到文章编辑器的「图库」中添加。</p>;
        }
        return <PostGalleryBlock images={images} title={gallery.title || undefined} />;
      }
      return <code className={className} {...props}>{children}</code>;
    },
    pre: ({ children, ...props }) => {
      const child = Array.isArray(children) ? children[0] : children;
      const childProps = isValidElement(child) ? (child.props as { className?: unknown }) : null;
      const isGallery = Boolean(childProps && typeof childProps.className === "string" && childProps.className.includes("language-gallery"));
      const isMermaid = isValidElement(child) && child.type === MermaidBlock;
      if (isGallery || isMermaid) return <>{child}</>;
      return <div className="group relative"><button onClick={async (event) => { const code = event.currentTarget.parentElement?.querySelector("code")?.textContent || ""; await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1600); }} className="absolute right-3 top-3 z-10 rounded-lg border border-white/10 bg-white/5 p-2 text-white/45 opacity-0 transition hover:text-white group-hover:opacity-100 focus:opacity-100" aria-label="复制代码">{copied ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}</button><pre {...props}>{children}</pre></div>;
    },
  };
  return <>
    <div id="article-content" className="prose-anime" style={{ fontSize }}><ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex, rehypeHighlight]} components={components}>{content}</ReactMarkdown></div>
    <AnimatePresence>{image && <motion.div role="dialog" aria-modal="true" aria-label="图片预览" className="fixed inset-0 z-[80] grid place-items-center bg-black/85 p-6 backdrop-blur-lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setImage("")}><button className="absolute right-6 top-6 rounded-full bg-white/10 p-3 text-white" onClick={() => setImage("")} aria-label="关闭图片"><X /></button>{/* eslint-disable-next-line @next/next/no-img-element */}<motion.img initial={{ scale: .9 }} animate={{ scale: 1 }} src={image} alt="放大预览" className="max-h-[90vh] max-w-full rounded-2xl object-contain" onClick={(event) => event.stopPropagation()} /></motion.div>}</AnimatePresence>
  </>;
}
