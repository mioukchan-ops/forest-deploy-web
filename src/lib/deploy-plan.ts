import type { Project } from "./projects";
import { existsSync, readFileSync } from "node:fs";
import { operatingPath } from "./runtime-path";

export type DeployTarget = "dev" | "prod";
export type DeployCheck = { label: string; status: "pass" | "blocked" | "info"; detail: string };
export type DeployPlan = {
  projectId: string;
  target: DeployTarget;
  ready: boolean;
  checks: DeployCheck[];
  message: string;
};

const TEXT = {
  source: "\uC18C\uC2A4 \uD3F4\uB354",
  configured: "\uBC30\uD3EC \uC124\uC815",
  runner: "\uBE4C\uB4DC \uC2E4\uD589\uAE30",
  commit: "Git \uCEE4\uBC0B",
  present: "\uC5F0\uACB0\uB41C \uAC1C\uBC1C \uD3F4\uB354\uAC00 \uD655\uC778\uB429\uB2C8\uB2E4.",
  missingConfig: "\uC774 \uD504\uB85C\uC81D\uD2B8\uC758 \uBC30\uD3EC \uB300\uC0C1\uACFC \uBC29\uBC95\uC774 \uB4F1\uB85D\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.",
  prodConfig: "\uC6B4\uC601 \uB4F1\uB85D\uC744 \uD655\uC778\uD588\uC2B5\uB2C8\uB2E4. \uC2E4\uC81C \uBC30\uD3EC \uC2B9\uC778\uC740 \uBCC4\uB3C4\uC785\uB2C8\uB2E4.",
  devConfig: "\uAC1C\uBC1C \uD658\uACBD \uBC30\uD3EC \uB300\uC0C1\uC740 \uC544\uC9C1 \uB4F1\uB85D\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.",
  runnerMissing: "\uC6B4\uC601 PC \uBE4C\uB4DC \uB300\uAE30\uC5F4\uC740 \uC788\uC9C0\uB9CC \uC2B9\uC778\uB41C \uC2E4\uD589 \uC124\uC815\uACFC \uBC31\uC5C5\uC774 \uD544\uC694\uD569\uB2C8\uB2E4.",
  commitMissing: "\uBC30\uD3EC\uD560 Git \uCEE4\uBC0B \uBC88\uD638(40\uC790\uB9AC)\uB97C \uC9C0\uC815\uD574\uC57C \uD569\uB2C8\uB2E4.",
  blocked: "\uBC30\uD3EC \uC900\uBE44\uAC00 \uB05D\uB098\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.",
  invalid: "\uD504\uB85C\uC81D\uD2B8\uC640 \uBC30\uD3EC \uB300\uC0C1\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694.",
  unknown: "\uB4F1\uB85D\uB418\uC9C0 \uC54A\uC740 \uD504\uB85C\uC81D\uD2B8\uC785\uB2C8\uB2E4.",
} as const;
const devPorts: Record<string, number> = {
  vastForest: 4700, "vastForest-erp": 4710, "dongMng-web": 4720,
  "edu-ai-admin-web": 4730, "edu-ai-student-web": 4731,
  "edu-ai-academy-web": 4732, "edu-ai-parent-web": 4733,
};

export function validatePlanInput(input: unknown): { projectId: string; target: DeployTarget } | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  if (typeof value.projectId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(value.projectId)) return null;
  if (value.target !== "dev" && value.target !== "prod") return null;
  return { projectId: value.projectId, target: value.target };
}

export function createDeployPlan(input: unknown, projects: Project[], configFile = operatingPath("ForestDeploy", "config", "projects.json"), workerFile = operatingPath("ForestDeploy", "tools", "build-worker.mjs")): DeployPlan | { error: string; status: 400 | 404 } {
  const valid = validatePlanInput(input);
  if (!valid) return { error: TEXT.invalid, status: 400 };
  const project = projects.find((item) => item.id === valid.projectId);
  if (!project) return { error: TEXT.unknown, status: 404 };
  let targetReady = false;
  let runnerReady = false;
  try {
    const config = JSON.parse(readFileSync(configFile, "utf8").replace(/^\uFEFF/, ""));
    targetReady = Array.isArray(config.projects) && config.projects.some((item: { id: string; source: string; targets?: Record<string, { enabled?: boolean; activate?: boolean }> }) =>
      item.id === project.id && item.source === project.source &&
      item.targets?.[valid.target]?.enabled === true && item.targets?.[valid.target]?.activate === true) &&
      (valid.target === "prod" || devPorts[project.id] !== undefined);
    runnerReady = targetReady && existsSync(workerFile);
  } catch { /* Missing configuration is shown as blocked. */ }
  const revision = (input as Record<string, unknown>).revision;
  const revisionReady = typeof revision === "string" && /^[a-f0-9]{40}$/i.test(revision);
  const checks: DeployCheck[] = [
    { label: TEXT.source, status: "pass", detail: TEXT.present },
    { label: TEXT.configured, status: targetReady ? "pass" : "blocked",
      detail: targetReady ? valid.target === "dev" ? `개발 PC에서 접속: http://127.0.0.1:${devPorts[project.id]} (운영 PC에서 빌드한 후 개발 PC에서 실행합니다).` : TEXT.prodConfig
        : valid.target === "dev" ? TEXT.devConfig : TEXT.missingConfig },
    { label: TEXT.runner, status: runnerReady ? "pass" : "blocked", detail: runnerReady ? valid.target === "dev" ? "운영 PC 빌드 실행기를 확인했습니다. 개발 배포는 메모리 대기 없이 순차 처리합니다." : "운영 PC 실행기와 대상 설정을 확인했습니다. 요청은 순차 처리합니다." : valid.target === "dev" ? "개발 배포 대상과 운영 PC 빌드 실행기 설정이 필요합니다." : TEXT.runnerMissing },
    { label: TEXT.commit, status: revisionReady ? "pass" : "blocked", detail: revisionReady ? "지정 버전의 실제 Git 존재 여부는 실행 시 다시 검사합니다." : TEXT.commitMissing },
  ];
  const ready = checks.every(check => check.status !== "blocked");
  return { ...valid, ready, checks, message: ready ? "배포를 요청할 수 있습니다." : TEXT.blocked };
}
