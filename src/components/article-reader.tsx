"use client";

import { useState } from "react";
import { Markdown } from "./markdown";
import { ReadingControls } from "./reading-tools";

export function ArticleReader({ content, galleries = [] }: { content: string; galleries?: Array<{ images: string; title?: string | null }> }) {
  const [fontSize, setFontSize] = useState(16);
  return <><Markdown content={content} fontSize={fontSize} galleries={galleries} /><ReadingControls fontSize={fontSize} setFontSize={setFontSize} /></>;
}
