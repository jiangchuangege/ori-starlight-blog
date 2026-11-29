import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Coffee, Heart, MessageCircle, QrCode, ShieldCheck, Sparkles, WalletCards } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { safeUrl } from "@/components/public-extras/utils";
import { getPublicSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "请我喝杯茶", description: "如果星屿的内容曾帮到你，可以用自愿打赏或一封留言支持这座小岛继续生长。", alternates: { canonical: "/support" } };

export default async function SupportPage() {
  const values = await getPublicSettings();
  const enabled = values.paymentQrEnabled === "true";
  const wechat = { name: "微信", key: "supportWechatQr", image: enabled ? safeUrl(values.supportWechatQr, true) : null, className: "from-emerald-400/15 to-emerald-300/5 text-emerald-200", alt: "星屿日志微信打赏二维码" };
  const alipay = { name: "支付宝", key: "supportAlipayQr", image: enabled ? safeUrl(values.supportAlipayQr, true) : null, className: "from-sky-400/15 to-sky-300/5 text-sky-200", alt: "星屿日志支付宝打赏二维码" };
  const generic = { name: "通用收款码", key: "paymentQrImage", image: enabled ? safeUrl(values.paymentQrImage, true) : null, className: "from-amber-400/15 to-pink-300/5 text-amber-200", alt: "星屿日志收款二维码" };
  const hasSpecific = Boolean(wechat.image || alipay.image);
  const methods = hasSpecific ? [wechat, alipay, ...(generic.image ? [generic] : [])] : generic.image ? [generic] : [wechat, alipay];

  return <>
    <PageHero eyebrow="A cup of warmth" title="请我喝杯茶" description="如果某篇文字曾解决你的困惑，或某段旋律陪你走过片刻，你的鼓励会让这座小岛继续安静地发光。" />
    <div className="section-shell max-w-6xl space-y-8">
      <section className="glass-panel relative overflow-hidden rounded-[30px] p-7 text-center md:p-10"><div className="absolute left-1/2 top-0 h-40 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-400/15 blur-3xl" /><Coffee className="relative mx-auto text-amber-200" size={28} /><h2 className="relative mt-4 font-display text-2xl">让热爱有一点现实的温度</h2><p className="relative mx-auto mt-4 max-w-2xl text-sm leading-7 text-white/50">打赏完全自愿，金额多少并不重要。它会用于服务器、域名、内容创作与偶尔的一杯热茶。这里没有任何付费墙，你的阅读、分享和真诚反馈同样珍贵。</p><div className="relative mt-6 flex flex-wrap justify-center gap-2 text-[10px] text-white/40"><span className="badge"><ShieldCheck size={11} className="mr-1.5" />本站不保存支付账号</span><span className="badge"><Heart size={11} className="mr-1.5" />不承诺额外权益</span><span className="badge"><Sparkles size={11} className="mr-1.5" />理性量力而行</span></div></section>

      <section aria-labelledby="support-methods"><div className="mb-5 text-center"><p className="eyebrow justify-center">Choose your way</p><h2 id="support-methods" className="font-display text-2xl">选择熟悉的方式</h2><p className="mt-2 text-xs text-white/35">请使用对应 App 扫码，并在支付前核对收款方信息。</p></div><div className="grid gap-6 md:grid-cols-2">{methods.map((method) => <article key={method.key} className={`glass-panel rounded-[28px] bg-gradient-to-br p-6 md:p-8 ${method.className}`}><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-white/[.06]"><WalletCards size={18} /></span><div><h3 className="font-display text-xl text-white/85">{method.name}</h3><p className="mt-1 text-[10px] text-white/30">自愿支持星屿日志</p></div></div><div className="mt-6 grid aspect-square max-w-[300px] mx-auto place-items-center rounded-[24px] border border-white/10 bg-white/[.04] p-5">{method.image ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={method.image} alt={method.alt} className="h-full w-full rounded-xl bg-white object-contain" /></> : <div className="text-center"><QrCode size={42} className="mx-auto opacity-25" /><p className="mt-4 text-sm text-white/55">尚未配置{method.name}收款码</p><p className="mt-2 text-[10px] leading-5 text-white/25">岛主尚未在公开站点设置中上传二维码。<br />你仍可以通过留言或分享表达支持。</p></div>}</div>{method.image && <p className="mt-5 text-center text-[10px] text-white/30">打开{method.name}，扫描二维码</p>}</article>)}</div></section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="glass-panel rounded-[24px] p-6"><Heart size={19} className="text-rose-200" /><h2 className="mt-4 font-display text-lg">关于打赏记录与致谢</h2><p className="mt-3 text-xs leading-6 text-white/45">本站不会主动公开打赏金额或支付信息，也不展示未经确认的打赏记录。如果你希望留下署名或一句感谢，可以在留言板说明；是否公开展示完全由你决定。</p></section>
        <section className="glass-panel rounded-[24px] p-6"><MessageCircle size={19} className="text-cyan-200" /><h2 className="mt-4 font-display text-lg">不花钱的支持也很闪亮</h2><p className="mt-3 text-xs leading-6 text-white/45">留下一条认真评论、把文章分享给需要的人，或订阅下一次更新，都是让小岛继续生长的力量。</p><div className="mt-4 flex flex-wrap gap-3 text-xs"><Link href="/guestbook" className="flex items-center gap-1 text-violet-200/70 hover:text-violet-100">写一封留言<ArrowRight size={12} /></Link><Link href="/subscribe" className="flex items-center gap-1 text-cyan-200/70 hover:text-cyan-100">订阅更新<ArrowRight size={12} /></Link></div></section>
      </div>
      <p className="text-center text-[10px] leading-6 text-white/25">请勿通过扫码页面以外的陌生链接付款。如遇二维码失效或误操作，请通过留言板联系岛主；支付服务由相应平台提供。</p>
    </div>
  </>;
}
