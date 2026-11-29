"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  useEffect(() => setVisible(!localStorage.getItem("ori-cookie-choice")), []);
  const choose = (value: string) => {
    localStorage.setItem("ori-cookie-choice", value);
    setVisible(false);
  };
  return <AnimatePresence>{visible && <motion.aside initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} className="fixed bottom-24 left-4 z-50 max-w-sm rounded-2xl border border-white/15 bg-[#11142d]/90 p-5 text-sm text-white/75 shadow-2xl backdrop-blur-2xl md:bottom-6" aria-label="Cookie 使用提示">
    <p className="mb-2 font-semibold text-white">让星光记住你的偏好</p>
    <p className="leading-6">仅使用本地存储保存主题、音量和布局选择。访问统计采用匿名标识，详见 <Link href="/privacy" className="text-cyan-300 underline">隐私政策</Link>。</p>
    <div className="mt-4 flex gap-2"><button onClick={() => choose("accepted")} className="rounded-full bg-violet-500 px-4 py-2 text-white hover:bg-violet-400">接受</button><button onClick={() => choose("essential")} className="rounded-full border border-white/15 px-4 py-2 hover:bg-white/10">仅必要功能</button></div>
  </motion.aside>}</AnimatePresence>;
}
