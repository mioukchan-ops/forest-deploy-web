import { RefreshCw, Settings2 } from "lucide-react";
import { readConfiguredProjects } from "@/lib/operations-overview";
import "@/styles/operations.css";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { available, projects } = await readConfiguredProjects();

  return (
    <div className="deploy-operations">
      <header className="page-heading deploy-operations__header">
        <div>
          <h1><span className="page-title-icon"><Settings2 size={22} aria-hidden="true" /></span><span>배포 설정</span></h1>
          <p>운영 서버에 등록된 프로젝트를 조회합니다. 변경은 이 화면에서 진행하지 않습니다.</p>
        </div>
        <a className="button secondary" href="/settings"><RefreshCw size={16} aria-hidden="true" /><span>새로고침</span></a>
      </header>
      {!available ? (
        <p className="erp-card dong-query-card deploy-operations__empty" role="status">운영 서버의 프로젝트 설정을 읽을 수 없습니다.</p>
      ) : projects.length === 0 ? (
        <p className="erp-card dong-query-card deploy-operations__empty" role="status">등록된 프로젝트가 없습니다.</p>
      ) : (
        <div className="dong-card-grid deploy-operations__list">
          {projects.map((project) => (
            <article className="erp-card dong-query-card deploy-operations__card" key={project.id}>
              <h2>{project.id}</h2>
              <dl className="deploy-key-values">
                <div><dt>실행 방식</dt><dd>{project.runtimeMode ?? "확인 필요"}</dd></div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
