import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Braces, Code2, Coffee, Github, Heart, Mail, MessageCircle, Music2, Palette, Rss, Send, Sparkles } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { formatDate, safeUrl } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "关于岛主",
  description: "认识星屿日志的岛主、技能与兴趣，回望这座个人岛屿的成长轨迹。",
  alternates: { canonical: "/about" },
};

const skills = [
  { icon: Code2, title: "前端构筑", text: "React · Next.js · TypeScript", detail: "把复杂的交互做得轻盈，把性能与可访问性放在心上。", color: "text-cyan-200" },
  { icon: Braces, title: "后端探索", text: "Node.js · Prisma · REST API", detail: "认真设计数据与接口，让每一份内容都能可靠抵达。", color: "text-violet-200" },
  { icon: Palette, title: "视觉与体验", text: "UI Design · Motion · Responsive", detail: "偏爱克制的动效、温柔的渐变，以及恰好的留白。", color: "text-rose-200" },
];

export default async function AboutPage() {
  const [events, settings] = await Promise.all([
    prisma.timelineEvent.findMany({ orderBy: [{ date: "desc" }, { sort: "desc" }], take: 6 }),
    prisma.setting.findMany({ where: { isPublic: true, key: { in: ["socialGithub", "socialBilibili", "socialEmail"] } } }),
  ]);
  const social = Object.fromEntries(settings.map((item) => [item.key, item.value]));
  const github = safeUrl(social.socialGithub);
  const bilibili = safeUrl(social.socialBilibili);

  return <>
    <PageHero eyebrow="Keeper of the island" title="你好，我是岛主" description="一个喜欢在代码与幻想之间散步的人。这里不追赶喧嚣，只收藏真诚的表达与持续生长的热爱。" />
    <div className="section-shell space-y-8">
      <section className="glass-panel relative overflow-hidden rounded-[30px] p-6 md:p-10">
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-violet-500/15 blur-3xl" />
        <div className="relative grid items-center gap-8 md:grid-cols-[180px_1fr] md:gap-10">
          <div className="relative mx-auto w-40 md:w-full">
            <div className="absolute -inset-3 rounded-[36px] bg-gradient-to-br from-cyan-300/25 via-violet-400/15 to-rose-300/20 blur-xl" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/avatar.jpg" alt="星屿日志岛主的二次元头像" className="relative aspect-square w-full rounded-[30px] border border-white/15 object-cover shadow-2xl" />
            <span className="contrast-pill absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#171a35]/90 px-3 py-1.5 text-[10px] text-cyan-100 backdrop-blur-xl"><Sparkles size={11} />正在认真生活</span>
          </div>
          <div>
            <p className="eyebrow">A little introduction</p>
            <h2 className="font-display text-2xl text-white md:text-3xl">愿以微光，回应世界</h2>
            <div className="mt-5 space-y-4 text-sm leading-7 text-white/55">
              <p>我是「星屿日志」的创作者与维护者，一名热爱 Web 技术的开发者。白天与组件、数据和接口打交道，夜晚则喜欢读书、听音乐，在二次元的世界里寻找灵感。</p>
              <p>我相信好的作品不仅有严谨的逻辑，也应该有温度。这个站点既是技术实验田，也是数字手帐：记录踩过的坑、看过的风景，以及那些值得被认真记住的普通日子。</p>
            </div>
            <div className="mt-6 flex flex-wrap gap-2 text-[11px] text-white/50">
              <span className="badge !px-3 !py-1.5"><Coffee size={12} className="mr-1.5 text-amber-200" />咖啡与茶都爱</span>
              <span className="badge !px-3 !py-1.5"><BookOpen size={12} className="mr-1.5 text-violet-200" />长期阅读者</span>
              <span className="badge !px-3 !py-1.5"><Music2 size={12} className="mr-1.5 text-cyan-200" />原声音乐收藏者</span>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-skills">
        <div className="mb-5"><p className="eyebrow">Skills & curiosity</p><h2 id="about-skills" className="font-display text-2xl">正在磨砺的能力</h2></div>
        <div className="grid gap-5 md:grid-cols-3">{skills.map((skill) => <article key={skill.title} className="glass-panel card-shine rounded-[24px] p-6 transition hover:-translate-y-1 hover:border-white/20"><skill.icon className={skill.color} size={24} /><h3 className="mt-5 font-display text-lg">{skill.title}</h3><p className="mt-2 text-[11px] tracking-wide text-white/60">{skill.text}</p><p className="mt-4 text-xs leading-6 text-white/40">{skill.detail}</p></article>)}</div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_.8fr]">
        <section className="glass-panel rounded-[28px] p-6 md:p-8" aria-labelledby="about-timeline">
          <div className="mb-6 flex items-center justify-between"><div><p className="eyebrow !mb-1">Island chronicle</p><h2 id="about-timeline" className="font-display text-xl">小岛成长记</h2></div><Link href="/timeline" className="flex items-center gap-1 text-xs text-white/40 hover:text-cyan-200">完整时间线<ArrowRight size={13} /></Link></div>
          {events.length ? <ol className="relative ml-2 space-y-6 border-l border-white/10 pl-6">{events.map((event) => <li key={event.id} className="relative"><span className="absolute -left-[29px] top-1.5 h-[7px] w-[7px] rounded-full bg-violet-300 ring-4 ring-violet-400/10" /><time className="text-[10px] text-cyan-200/50" dateTime={event.date.toISOString()}>{formatDate(event.date)}</time><h3 className="mt-1 text-sm text-white/80">{event.title}</h3>{event.description && <p className="mt-2 text-xs leading-5 text-white/40">{event.description}</p>}</li>)}</ol> : <div className="rounded-2xl border border-dashed border-white/10 px-5 py-8 text-center text-xs leading-6 text-white/35">第一篇岛屿编年史正在酝酿，先去文章里看看最近的思考吧。</div>}
        </section>

        <section className="glass-panel rounded-[28px] p-6 md:p-8" aria-labelledby="about-contact">
          <p className="eyebrow">Stay connected</p><h2 id="about-contact" className="font-display text-xl">在社交宇宙相遇</h2><p className="mt-3 text-xs leading-6 text-white/40">如果你也喜欢创造、阅读或 Ori 的森林，欢迎来打招呼。</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Link href="/guestbook" className="glass-soft flex items-center gap-3 rounded-2xl p-4 text-xs transition hover:bg-white/10"><MessageCircle size={17} className="text-violet-200" /><span><strong className="block font-medium text-white/75">留言交流</strong><span className="mt-1 block text-[10px] text-white/30">写下你的回声</span></span></Link>
            <Link href="/subscribe" className="glass-soft flex items-center gap-3 rounded-2xl p-4 text-xs transition hover:bg-white/10"><Mail size={17} className="text-cyan-200" /><span><strong className="block font-medium text-white/75">邮件订阅</strong><span className="mt-1 block text-[10px] text-white/30">不错过新的故事</span></span></Link>
            <a href="/rss.xml" target="_blank" rel="noopener noreferrer" className="glass-soft flex items-center gap-3 rounded-2xl p-4 text-xs transition hover:bg-white/10"><Rss size={17} className="text-orange-200" /><span><strong className="block font-medium text-white/75">RSS Feed</strong><span className="mt-1 block text-[10px] text-white/30">用熟悉的方式阅读</span></span></a>
            {github && <a href={github} target="_blank" rel="noopener noreferrer" className="glass-soft flex items-center gap-3 rounded-2xl p-4 text-xs transition hover:bg-white/10"><Github size={17} className="text-white/70" /><span><strong className="block font-medium text-white/75">GitHub</strong><span className="mt-1 block text-[10px] text-white/30">一起看看代码</span></span></a>}
            {bilibili && <a href={bilibili} target="_blank" rel="noopener noreferrer" className="glass-soft flex items-center gap-3 rounded-2xl p-4 text-xs transition hover:bg-white/10"><Send size={17} className="text-pink-200" /><span><strong className="block font-medium text-white/75">哔哩哔哩</strong><span className="mt-1 block text-[10px] text-white/30">发现另一面</span></span></a>}
          </div>
        </section>
      </div>

      <section className="glass-panel relative overflow-hidden rounded-[28px] p-8 text-center md:p-10">
        <Heart className="mx-auto text-rose-300" size={25} /><h2 className="mt-4 font-display text-2xl">让彼此的岛屿相连</h2><p className="mx-auto mt-3 max-w-lg text-xs leading-6 text-white/45">如果你也维护着一个真诚、独立的小站，欢迎申请友情链接。愿我们跨越信息的海洋，成为彼此旅途中的路标。</p><Link href="/links#apply" className="anime-button mt-6 !px-5 !py-2.5 !text-xs">申请加入友人帐<ArrowRight size={14} /></Link>
      </section>
    </div>
  </>;
}
