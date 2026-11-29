import type { Metadata } from "next";
import { ArrowUpRight, Code2, ExternalLink, FolderKanban, Github, GitBranch, Rocket } from "lucide-react";
import { PageHero } from "@/components/page-hero";
import { EmptyState } from "@/components/public-extras/empty-state";
import { parseStringArray, safeUrl } from "@/components/public-extras/utils";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "创造之物", description: "星屿岛主的项目与代码实验，记录从灵感、构建到持续维护的过程。", alternates: { canonical: "/projects" } };

const statusMap: Record<string, { label: string; className: string }> = {
  active: { label: "持续维护", className: "bg-emerald-300/10 text-emerald-200" },
  developing: { label: "开发中", className: "bg-cyan-300/10 text-cyan-200" },
  completed: { label: "已完成", className: "bg-violet-300/10 text-violet-200" },
  paused: { label: "暂时搁置", className: "bg-amber-300/10 text-amber-200" },
  archived: { label: "已归档", className: "bg-white/5 text-white/40" },
};

export default async function ProjectsPage() {
  const projects = await prisma.project.findMany({ orderBy: [{ sort: "asc" }, { createdAt: "desc" }] });
  return <>
    <PageHero eyebrow="Made with curiosity" title="创造之物" description="代码不只是指令，也可以长成有用的工具与温柔的作品。这里收藏从灵感出发、亲手构建的一切。"><div className="mt-6 flex items-center gap-2 text-xs text-cyan-200/60"><FolderKanban size={14} />{projects.length} 个创造计划</div></PageHero>
    <div className="section-shell">
      {projects.length ? <div className="grid gap-7 md:grid-cols-2">{projects.map((project) => {
        const stack = parseStringArray(project.techStack);
        const status = statusMap[project.status] || { label: project.status, className: "bg-white/5 text-white/50" };
        const url = safeUrl(project.url, true);
        const repository = safeUrl(project.repository);
        const screenshot = safeUrl(project.screenshot, true);
        return <article key={project.id} className="glass-panel card-shine group flex overflow-hidden rounded-[28px] transition duration-300 hover:-translate-y-1 hover:border-violet-300/25 max-md:flex-col md:max-lg:flex-col">
          <div className="relative aspect-[16/9] shrink-0 overflow-hidden bg-gradient-to-br from-violet-500/15 to-cyan-300/10 md:max-lg:aspect-[16/9] lg:aspect-auto lg:w-[42%]">
            {screenshot ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={screenshot} alt={`${project.name}项目截图`} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" /></> : <div className="absolute inset-0 grid place-items-center"><Code2 size={46} className="text-violet-200/35" aria-hidden="true" /></div>}
            <div className="absolute inset-0 bg-gradient-to-t from-[#10132b]/70 via-transparent to-transparent" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col p-6 md:p-7">
            <div className="flex items-start justify-between gap-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] ${status.className}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{status.label}</span><GitBranch size={16} className="text-white/15" /></div>
            <h2 className="mt-5 font-display text-2xl text-white/90">{project.name}</h2><p className="mt-3 text-xs leading-6 text-white/45">{project.description}</p>
            {stack.length > 0 && <ul className="mt-5 flex flex-wrap gap-2" aria-label="技术栈">{stack.map((tech) => <li key={tech} className="rounded-lg border border-cyan-200/10 bg-cyan-300/[.06] px-2.5 py-1 font-mono text-[10px] text-cyan-100/60">{tech}</li>)}</ul>}
            <div className="mt-auto flex flex-wrap gap-3 pt-7">{url && <a href={url} target={url.startsWith("/") ? undefined : "_blank"} rel={url.startsWith("/") ? undefined : "noopener noreferrer"} className="anime-button !px-4 !py-2 !text-[11px]"><Rocket size={13} />访问项目<ArrowUpRight size={12} /></a>}{repository && <a href={repository} target="_blank" rel="noopener noreferrer" className="ghost-button !px-4 !py-2 !text-[11px]"><Github size={13} />查看仓库<ExternalLink size={11} /></a>}{!url && !repository && <span className="text-[10px] text-white/25">项目链接整理中</span>}</div>
          </div>
        </article>;
      })}</div> : <EmptyState icon={FolderKanban} title="工作台上暂时没有公开项目" description="新的灵感也许正在编辑器里生长。等项目准备就绪，会在这里展示它的故事与技术细节。" action={{ href: "/archive", label: "看看开发随笔" }} />}
    </div>
  </>;
}
