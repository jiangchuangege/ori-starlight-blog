"use client";

import { Bookmark, Check, Copy, Download, Heart, QrCode, Share2, Twitter, X } from "lucide-react";
import { useEffect, useState } from "react";

async function responseMessage(response: Response, fallback: string) {
  try { const body = await response.json() as { message?: string }; return body.message || fallback; } catch { return fallback; }
}

export function PostEngagement({ postId, title, initialLikes, allowLikes = true, initialFavorited = false }: { postId: string; title: string; initialLikes: number; allowLikes?: boolean; initialFavorited?: boolean }) {
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(false);
  const [favorited, setFavorited] = useState(initialFavorited);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  useEffect(() => { setLiked(localStorage.getItem(`ori-like-${postId}`) === "1"); setUrl(window.location.href); }, [postId]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setQrOpen(false); };
    window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close);
  }, []);
  const trackShare = (channel: string) => { void fetch(`/api/v1/posts/${postId}/share`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel }) }).catch(() => undefined); };
  const like = async () => {
    const previous = liked;
    setLiked(!previous); setLikes((value) => Math.max(0, value + (previous ? -1 : 1))); setMessage("");
    try {
      const response = await fetch(`/api/v1/posts/${postId}/like`, { method: previous ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fingerprint: localStorage.getItem("ori-visitor") || (() => { const value = crypto.randomUUID(); localStorage.setItem("ori-visitor", value); return value; })() }) });
      if (!response.ok) throw new Error(await responseMessage(response, "点赞失败"));
      localStorage.setItem(`ori-like-${postId}`, previous ? "0" : "1");
    } catch (error) { setLiked(previous); setLikes(initialLikes); setMessage(error instanceof Error ? error.message : "操作未成功，请稍后重试"); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); trackShare("copy"); setTimeout(() => setCopied(false), 1500); } catch { setMessage("浏览器未允许复制，请从地址栏复制链接"); } };
  const toggleFavorite = async () => {
    setFavoriteBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/v1/posts/${postId}/favorite`, { method: favorited ? "DELETE" : "POST", headers: { "Content-Type": "application/json" } });
      if (response.status === 401) { setMessage("请先登录后再收藏文章"); return; }
      if (!response.ok) throw new Error(await responseMessage(response, "收藏失败"));
      setFavorited(!favorited);
      setMessage(favorited ? "已取消收藏" : "已收藏，可在「我的星图」中查看");
    } catch (error) { setMessage(error instanceof Error ? error.message : "操作未成功，请稍后重试"); }
    finally { setFavoriteBusy(false); }
  };
  const share = async () => { if (navigator.share) { try { await navigator.share({ title, url: location.href }); trackShare("system"); } catch { /* 用户取消分享 */ } } else { await copy(); setMessage("链接已复制，可以分享给朋友了"); } };
  const qrUrl = `/api/v1/posts/${postId}/qr?title=${encodeURIComponent(title)}`;
  return <div className="mt-10 rounded-2xl border border-white/10 bg-white/[.035] p-5 text-center"><p className="text-xs opacity-45">如果这篇文字曾带给你一点微光</p>{allowLikes && <button onClick={like} className={`mx-auto mt-4 flex items-center gap-2 rounded-full px-6 py-3 text-sm transition ${liked ? "bg-rose-400/20 text-rose-300" : "bg-white/5 hover:bg-rose-400/10 hover:text-rose-200"}`} aria-pressed={liked}><Heart size={18} className={liked ? "fill-current" : ""} />{liked ? "已点亮" : "点亮星光"} · {likes}</button>}<button onClick={toggleFavorite} disabled={favoriteBusy} className={`mx-auto mt-4 flex items-center gap-2 rounded-full px-5 py-2.5 text-xs transition disabled:opacity-60 ${favorited ? "bg-amber-300/20 text-amber-200" : "bg-white/5 hover:bg-amber-300/10 hover:text-amber-200"}`} aria-pressed={favorited}><Bookmark size={15} className={favorited ? "fill-current" : ""} />{favoriteBusy ? "处理中…" : favorited ? "已收藏" : "收藏这篇文章"}</button><div className="mt-5 flex flex-wrap items-center justify-center gap-2"><button onClick={copy} className="ghost-button !px-4 !py-2 !text-xs">{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "已复制" : "复制链接"}</button><button onClick={share} className="ghost-button !px-4 !py-2 !text-xs"><Share2 size={13} />系统分享</button><button onClick={() => { setQrOpen(true); trackShare("wechat"); }} className="ghost-button !px-4 !py-2 !text-xs"><QrCode size={13} />微信 / 二维码</button><a onClick={() => trackShare("twitter")} href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className="ghost-button !px-4 !py-2 !text-xs" aria-label="分享到 Twitter"><Twitter size={13} />Twitter</a><a onClick={() => trackShare("weibo")} href={`https://service.weibo.com/share/share.php?title=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className="ghost-button !px-4 !py-2 !text-xs">微博</a><a onClick={() => trackShare("qzone")} href={`https://sns.qzone.qq.com/cgi-bin/qzshare/cgi_qzshare_onekey?title=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className="ghost-button !px-4 !py-2 !text-xs">QQ 空间</a></div>{message && <p className="mt-3 text-xs text-cyan-300" role="status">{message}</p>}
    {qrOpen && <div role="dialog" aria-modal="true" aria-label="文章二维码分享" className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/85 p-5 text-left" onClick={() => setQrOpen(false)}><div className="relative w-full max-w-sm rounded-3xl bg-white p-7 text-center text-slate-800 shadow-2xl" onClick={(event) => event.stopPropagation()}><button onClick={() => setQrOpen(false)} className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="关闭二维码"><X size={18} /></button><h2 className="font-semibold">扫码阅读或微信分享</h2><p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">{title}</p><div className="mx-auto mt-5 aspect-square max-w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white p-3">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={qrUrl} alt={`${title} 的文章二维码`} className="h-full w-full" /></div><p className="mt-4 text-xs leading-5 text-slate-500">微信中长按二维码识别，或下载后发送到聊天与朋友圈。</p><a href={qrUrl} download={`${title.slice(0, 40)}-二维码.svg`} onClick={() => trackShare("qr-download")} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-xs font-medium text-white hover:bg-violet-700"><Download size={14} />下载二维码</a></div></div>}
  </div>;
}

export function PostView({ postId }: { postId: string }) {
  useEffect(() => {
    const key = `ori-view-${postId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    fetch(`/api/v1/posts/${postId}/view`, { method: "POST" }).catch(() => undefined);
  }, [postId]);
  return null;
}
