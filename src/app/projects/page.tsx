import { FolderKanban, RefreshCw, Server } from "lucide-react";
import Link from "next/link";
import { discoverProjects } from "@/lib/projects";
import { ProjectDevelopmentStatus } from "@/components/project-development-status";
import { SearchPanel } from "@/shared/components/search-panel";
import { Input } from "@/shared/components/ui/input";
import "@/styles/projects.css";

export const dynamic = "force-dynamic";

const LABEL = {
  title: "\uD504\uB85C\uC81D\uD2B8",
  description: "\uC5F0\uACB0\uB41C \uAC1C\uBC1C \uC18C\uC2A4 \uD3F4\uB354\uC758 \uBC30\uD3EC \uC900\uBE44 \uC0C1\uD0DC\uB97C \uD655\uC778\uD569\uB2C8\uB2E4.",
  refresh: "\uC0C8\uB85C\uACE0\uCE68",
  summary: "\uD504\uB85C\uC81D\uD2B8 \uC694\uC57D",
  discovered: "\uBC1C\uACAC\uB41C \uD504\uB85C\uC81D\uD2B8",
  ready: "\uBC30\uD3EC \uC124\uC815\uB428",
  setup: "\uC124\uC815 \uD544\uC694",
  list: "\uD504\uB85C\uC81D\uD2B8 \uBAA9\uB85D",
  empty: "\uC811\uADFC \uAC00\uB2A5\uD55C \uD504\uB85C\uC81D\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4. \uAC1C\uBC1C PC \uACF5\uC720 \uC5F0\uACB0\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694.",
  kind: "\uC885\uB958",
  status: "\uC0C1\uD0DC",
  target: "\uC6B4\uC601 \uACBD\uB85C",
  unregistered: "\uBBF8\uB4F1\uB85D",
} as const;

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; setup?: string | string[] }> }) {
  const params = await searchParams;
  const keyword = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const setup = params.setup === "configured" || params.setup === "unconfigured" ? params.setup : "all";
  const projects = await discoverProjects();
  const ready = projects.filter((item) => item.configured).length;
  const visible = projects.filter(project => project.name.toLocaleLowerCase("ko").includes(keyword.toLocaleLowerCase("ko")) &&
    (setup === "all" || project.configured === (setup === "configured")));
  return <div className="deploy-projects">
    <header className="page-heading deploy-projects__header">
      <div><h1><span className="page-title-icon"><FolderKanban size={22} aria-hidden="true" /></span><span>{LABEL.title}</span></h1><p>{LABEL.description}</p></div>
      <a className="button secondary deploy-projects__refresh" href="/projects"><RefreshCw size={16} aria-hidden="true" /><span>{LABEL.refresh}</span></a>
    </header>
    <section className="dong-card-grid deploy-projects__summary" aria-label={LABEL.summary}>
      <div className="erp-card deploy-metric"><span>{LABEL.discovered}</span><strong data-align="right">{projects.length}</strong></div>
      <div className="erp-card deploy-metric"><span>{LABEL.ready}</span><strong data-align="right">{ready}</strong></div>
      <div className="erp-card deploy-metric"><span>{LABEL.setup}</span><strong data-align="right">{projects.length - ready}</strong></div>
    </section>
    <SearchPanel action="/projects" method="get" aria-label="프로젝트 검색" className="deploy-projects__search"
      filters={<label className="erp-field"><span>배포 설정</span><select name="setup" defaultValue={setup}><option value="all">전체</option><option value="configured">설정 완료</option><option value="unconfigured">설정 필요</option></select></label>}
      keyword={<Input type="search" name="q" aria-label="프로젝트명" placeholder="프로젝트명 검색" defaultValue={keyword} />}
      actions={(keyword || setup !== "all") && <Link href="/projects" prefetch={false} className="button secondary">검색 초기화</Link>} />
    <section className="dong-card-grid deploy-projects__list" aria-label={LABEL.list}>
      {projects.length === 0 ? <p className="erp-card dong-query-card deploy-projects__empty">{LABEL.empty}</p> :
        visible.length === 0 ? <p className="erp-card dong-query-card deploy-projects__empty">검색 결과가 없습니다.</p> :
        visible.map((project) => <article className="erp-card dong-query-card deploy-projects__card" key={project.id}>
          <header className="deploy-projects__identity"><h2 className="project-card-title"><Server aria-hidden="true" /><span>{project.name}</span></h2><p>{project.source}</p></header>
          <dl className="deploy-key-values"><div><dt>{LABEL.kind}</dt><dd>{project.stack}</dd></div>
            <div><dt>{LABEL.status}</dt><dd><span className={project.configured ? "deploy-projects__badge deploy-projects__badge--ready" : "deploy-projects__badge"}>{project.status}</span></dd></div>
            <div><dt>{LABEL.target}</dt><dd>{project.target ?? LABEL.unregistered}</dd></div></dl>
          <ProjectDevelopmentStatus projectId={project.id} configured={project.configured} />
        </article>)}
    </section>
  </div>;
}
