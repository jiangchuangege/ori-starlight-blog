"use client";

import { useEffect, useState } from "react";
import { Megaphone, X } from "lucide-react";

function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h << 5) - h + text.charCodeAt(i);
  return String(h);
}

export function AnnouncementBar() {
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [show, setShow] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/settings?public=true", { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!active) return;
        const data = body?.data || {};
        if (data.announcementEnabled !== "true") return;
        const t = String(data.announcementText || "").trim();
        if (!t) return;
        try { if (localStorage.getItem("ori-announcement-dismissed") === hash(t)) return; } catch { /* ignore */ }
        setText(t);
        setLink(String(data.announcementLink || "").trim());
        setShow(true);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  if (!show) return null;
  const dismiss = () => {
    try { localStorage.setItem("ori-announcement-dismissed", hash(text)); } catch { /* ignore */ }
    setShow(false);
  };
  const content = link ? (
    <a href={link} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{text}</a>
  ) : <span>{text}</span>;

  return (
    <div className="relative z-40 bg-gradient-to-r from-violet-600 via-indigo-600 to-fuchsia-600 text-white shadow-lg">
      <div className="mx-auto flex max-w-[1400px] items-center gap-3 px-4 py-2 text-sm">
        <Megaphone className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
        <span className="flex-1 truncate">{content}</span>
        <button onClick={dismiss} className="rounded-full p-1 transition hover:bg-white/15" aria-label="关闭公告">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
