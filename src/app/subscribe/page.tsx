import type { Metadata } from "next";
import Link from "next/link";
import { BellOff, CheckCircle2, MailCheck, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { SubscribeForm } from "@/components/public-extras/subscribe-form";

export const metadata: Metadata = { title: "订阅更新", description: "通过邮件、RSS 或 Atom 订阅星屿日志，不错过每一篇值得阅读的新故事。", alternates: { canonical: "/subscribe", types: { "application/rss+xml": "/rss.xml", "application/atom+xml": "/atom.xml" } } };

export default function SubscribePage() {
  return <>
    <PageHero eyebrow="Stay in the loop" title="下一次更新，轻轻告诉你" description="选择适合你的阅读方式。没有算法催促，没有无关推送，只有新故事完成时的一封短笺。" />
    <div className="section-shell grid max-w-6xl items-start gap-8 lg:grid-cols-[1fr_320px]">
      <SubscribeForm />
      <aside className="space-y-5 lg:sticky lg:top-24" aria-label="订阅说明">
        <section className="glass-panel rounded-[24px] p-6"><MailCheck size={20} className="text-cyan-200" /><h2 className="mt-4 font-display text-lg">需要确认一次</h2><p className="mt-3 text-xs leading-6 text-white/45">提交邮箱后，请查收确认邮件并点击其中的确认链接。双重确认可以避免他人误用你的邮箱；未确认的订阅不会被视为正式生效。</p></section>
        <section className="glass-panel rounded-[24px] p-6"><BellOff size={20} className="text-violet-200" /><h2 className="mt-4 font-display text-lg">随时自由退订</h2><p className="mt-3 text-xs leading-6 text-white/45">每封更新邮件都应提供退订入口，也可以使用订阅确认邮件中的管理或退订链接。退订后不再收到更新，相关记录会按照隐私政策处理。</p></section>
        <section className="glass-panel rounded-[24px] p-6"><ShieldCheck size={20} className="text-emerald-200" /><h2 className="mt-4 font-display text-lg">你的邮箱属于你自己</h2><ul className="mt-3 space-y-2 text-xs leading-6 text-white/45"><li className="flex gap-2"><CheckCircle2 size={13} className="mt-1 shrink-0 text-emerald-200/60" />不出售、不交换订阅信息</li><li className="flex gap-2"><CheckCircle2 size={13} className="mt-1 shrink-0 text-emerald-200/60" />不用于无关营销</li><li className="flex gap-2"><CheckCircle2 size={13} className="mt-1 shrink-0 text-emerald-200/60" />可以申请导出或删除</li></ul><Link href="/privacy" className="mt-4 inline-block text-[11px] text-violet-200/60 underline underline-offset-4 hover:text-violet-100">阅读完整隐私政策</Link></section>
      </aside>
    </div>
  </>;
}
