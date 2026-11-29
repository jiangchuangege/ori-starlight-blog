"use client";

import { useEffect, useState } from "react";
import { Coffee, Heart, X } from "lucide-react";

export function SupportWidget() {
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [image, setImage] = useState("");
  const [caption, setCaption] = useState("请作者喝杯咖啡 ☕");

  useEffect(() => {
    let active = true;
    fetch("/api/v1/settings?public=true", { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (!active) return;
        const data = body?.data || {};
        if (data.paymentQrEnabled !== "true") return;
        const img = String(data.paymentQrImage || "").trim();
        if (!img) return;
        setImage(img);
        setCaption(String(data.paymentCaption || "请作者喝杯咖啡 ☕").trim() || "请作者喝杯咖啡 ☕");
        setEnabled(true);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  if (!enabled) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-24 right-4 z-30 flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-pink-500 px-4 text-sm font-semibold text-white shadow-lg shadow-pink-500/30 transition hover:scale-105 active:scale-95 sm:bottom-28"
        aria-label="支持作者"
      >
        <Coffee className="h-4 w-4" />
        <span className="hidden sm:inline">请作者喝咖啡</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="支持作者">
          <button className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="关闭" />
          <div className="relative w-full max-w-xs overflow-hidden rounded-3xl bg-white p-6 text-center shadow-2xl">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="关闭">
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-amber-100 to-pink-100">
              <Heart className="h-6 w-6 text-pink-500" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">支持一下作者</h3>
            <p className="mt-1 text-sm text-slate-500">{caption}</p>
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image} alt="收款二维码" className="mx-auto max-h-64 w-auto rounded-xl" loading="lazy" />
            </div>
            <p className="mt-3 text-xs text-slate-400">扫码即可支持，感谢你的鼓励 ✨</p>
          </div>
        </div>
      )}
    </>
  );
}
