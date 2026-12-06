#!/usr/bin/env node
// Run this process on the operating PC. It builds one approved revision at a time.
// Builds and activates approved releases without stopping unrelated services or batches.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { prepareOperatingRelease, executeRelease, selectionForJob } from "./operating-release.mjs";
import { fetchDevelopmentPublicEnv, prepareDevelopmentRelease, reuseVerifiedDevelopmentBuild } from "./development-release.mjs";
import { progressForJob } from "../src/lib/deploy-progress.ts";
import { reserveOperation } from "./database-operation-gate.mjs";
import { commitDevelopmentChanges, requireProject } from "../src/lib/git-changes.ts";
import { synchronizeProductionGit, verifyProductionGit } from "./production-git-sync.mjs";
import { verifyActiveRelease } from "./verify-active-release.mjs";

const queueRoot = process.env.FOREST_DEPLOY_QUEUE_ROOT ?? "C:/ForestDeploy/queue";
const buildsRoot = process.env.FOREST_DEPLOY_BUILDS_ROOT ?? "D:/ForestFiles/ForestDeploy/builds";
const configFile = process.env.FOREST_DEPLOY_WORKER_CONFIG ?? "C:/ForestDeploy/config/projects.json";
const git = "C:/ForestServer/runtime/mingit/cmd/git.exe";
const buildModule = "C:/ForestDeploy/tools/build-runtime.mjs";
const jobPattern = /^[0-9a-f-]{36}\.json$/;
const reasonText = {
  GIT_SYNC_CONFIG_REQUIRED: "Git 저장소와 운영 소스 동기화 설정이 없어 배포를 중단했습니다.",
  GIT_SYNC_DEVELOPMENT_FAILED: "개발 PC의 Git 푸시 확인에 실패해 배포를 중단했습니다.",
  GIT_SYNC_REMOTE_UNAVAILABLE: "Git 원격 저장소를 확인할 수 없어 배포를 중단했습니다.",
  GIT_SYNC_REMOTE_MISMATCH: "Git 원격 버전이 배포 버전과 달라 배포를 중단했습니다.",
  GIT_SYNC_DIRTY: "개발 또는 운영 소스에 커밋되지 않은 변경이 있어 배포를 중단했습니다.",
  GIT_SYNC_REVISION_MISMATCH: "개발 또는 운영 소스 버전이 배포 버전과 다릅니다.",
  GIT_SYNC_NON_FAST_FORWARD: "운영 소스에 다른 이력이 있어 자동 동기화를 중단했습니다.",
  GIT_SYNC_COMMAND_FAILED: "Git 저장소 상태를 읽지 못해 배포를 중단했습니다.",
  GIT_SYNC_ROOT_INVALID: "등록된 소스 경로가 Git 저장소 루트와 다릅니다.",
  GIT_SYNC_BRANCH_INVALID: "현재 브랜치가 배포에 등록된 브랜치와 다릅니다.",
  GIT_SYNC_UPSTREAM_INVALID: "Git 추적 브랜치 설정이 배포 설정과 다릅니다.",
  GIT_SYNC_REMOTE_INVALID: "Git 원격 저장소가 승인된 저장소와 다릅니다.",
  GIT_SYNC_PUSH_FAILED: "개발 PC에서 Git 푸시에 실패했습니다. 권한 또는 원격 변경을 확인해 주세요.",
  GIT_SYNC_FETCH_FAILED: "운영 PC가 Git에서 버전을 내려받지 못했습니다. 읽기 권한을 확인해 주세요.",
  GIT_SYNC_CHECKOUT_CHANGED: "동기화 중 운영 소스 버전이 변경되어 배포를 중단했습니다.",
  GIT_SYNC_CHECKOUT_FAILED: "운영 소스의 Git 버전 전환에 실패했습니다.",
  GIT_SYNC_DEVELOPMENT_HOST_INVALID: "Git 동기화 수신기가 승인된 개발 PC에서 실행되지 않았습니다.",
  GIT_SYNC_INPUT_INVALID: "Git 동기화 요청의 프로젝트 또는 커밋이 올바르지 않습니다.",
  ACTIVE_RELEASE_INVALID: "활성 배포의 식별 정보가 올바르지 않습니다.",
  ACTIVE_RELEASE_MISMATCH: "운영 서비스의 활성 배포 기록이 요청한 버전과 다릅니다.",
  ACTIVE_ARCHIVE_MISMATCH: "운영 배포 압축 파일의 검증값이 다릅니다.",
  ACTIVE_BUILD_MISMATCH: "운영 빌드 번호가 요청한 빌드와 다릅니다.",
  ACTIVE_FILE_MISMATCH: "운영 실행 파일이 검증한 빌드 파일과 다릅니다.",
  ACTIVE_HEALTH_INVALID: "운영 서비스의 확인 주소가 올바르지 않습니다.",
  ACTIVE_HEALTH_FAILED: "운영 서비스의 응답을 확인하지 못했습니다.",
  GIT_COMMAND_FAILED: "개발 소스의 Git 처리에 실패했습니다. 공유 폴더 연결과 저장소 상태를 확인해 주세요.",
  SNAPSHOT_CHANGED: "자동 커밋 중 개발 파일이 변경되어 중단했습니다. 저장을 마친 후 다시 배포해 주세요.",
  GIT_INDEX_BUSY: "개발 저장소에서 다른 Git 작업이 실행 중입니다. 완료 후 다시 배포해 주세요.",
  GIT_CONFLICT: "개발 소스에 Git 충돌이 있습니다. 충돌을 해결한 후 다시 배포해 주세요.",
  GIT_UNSAFE_RENAME: "비밀 설정 파일과 일반 소스 사이에 이름 변경이 있어 자동 커밋을 중단했습니다.",
  GIT_UNSUPPORTED_FILE: "자동 커밋 대상에 링크 또는 하위 Git 저장소가 있어 중단했습니다. 해당 파일을 확인해 주세요.",
  SELECTION_CHANGED: "자동 커밋 대상이 변경되었습니다. 개발 파일 저장을 마친 후 다시 배포해 주세요.",
  PROJECT_SOURCE_NOT_APPROVED: "자동 커밋할 개발 소스 폴더가 승인되지 않았습니다.",
  FILE_NOT_ALLOWED: "자동 커밋할 수 없는 파일이 있어 중단했습니다. 개발 저장소를 확인해 주세요.",
  PROJECT_NOT_GIT_ROOT: "개발 소스 폴더가 독립된 Git 저장소가 아닙니다.",
  DEVELOPMENT_TARGET_INVALID: "개발 배포 대상이 승인되지 않았습니다.",
  DEVELOPMENT_TARGET_NOT_APPROVED: "이 프로젝트의 개발 서버 배포 설정이 아직 완료되지 않았습니다.",
  DEVELOPMENT_ENV_UNAVAILABLE: "개발 서버의 빌드 설정을 가져오지 못했습니다.",
  DEVELOPMENT_PUBLIC_ENV_INVALID: "개발 서버의 공개 빌드 설정 검증에 실패했습니다.",
  DEVELOPMENT_TRANSFER_FAILED: "개발 서버로 배포 파일을 전송하지 못했습니다.",
  DEVELOPMENT_PACKAGE_INVALID: "개발 서버용 배포 파일 검증에 실패했습니다.",
  DEVELOPMENT_ACTIVATION_FAILED: "개발 서버 전환 또는 상태 확인에 실패했습니다.",
  DEVELOPMENT_REUSE_INVALID: "이전 개발 배포 파일의 검증에 실패해 재시도를 중지했습니다.",
  DEV_DATABASE_NOT_READY: "개발 서버의 DB가 실행 중이지 않아 배포를 시작하지 않았습니다.",
  DEV_HOST_REQUIRED: "개발 서버의 실행 위치가 승인된 PC와 다릅니다.",
  DEV_PROJECT_UNSUPPORTED: "이 프로젝트는 개발 서버 배포 대상이 아닙니다.",
  DEV_RELEASE_INVALID: "개발 서버가 배포 번호를 거부했습니다.",
  DEV_ARCHIVE_INVALID: "개발 서버가 배포 압축 파일을 거부했습니다.",
  DEV_ARCHIVE_PATH_REJECTED: "배포 파일 내부 경로가 안전하지 않아 개발 서버가 거부했습니다.",
  DEV_ARCHIVE_LINK_REJECTED: "배포 파일에 허용되지 않은 링크가 있어 개발 서버가 거부했습니다.",
  DEV_RECEIVER_FAILED: "개발 서버 배포 수신기가 실패했습니다.",
  DEV_PROFILE_REQUIRED: "개발 서버 환경 설정을 확인할 수 없어 배포를 중지했습니다.",
  DEV_HEALTH_FAILED: "개발 서버 전환 후 웹 상태 확인에 실패했습니다.",
  DEV_RECOVERY_REQUIRES_OPERATOR: "개발 서버 자동 복구가 완료되지 않아 운영자 확인이 필요합니다.",
  DEV_ARCHIVE_HASH_MISMATCH: "개발 서버에 전송한 배포 파일의 검증값이 다릅니다.",
  DEV_BUILD_ID_MISMATCH: "개발 서버 배포 파일의 빌드 번호가 다릅니다.",
  DEV_MANIFEST_INVALID: "개발 서버가 배포 정보의 유효성을 거부했습니다.",
  DEV_RELEASE_EXISTS: "개발 서버에 같은 배포 번호가 이미 있습니다.",
  DEV_CURRENT_INVALID: "개발 서버의 현재 배포 상태를 확인할 수 없습니다.",
  DEV_PREVIOUS_INVALID: "개발 서버의 이전 배포 상태를 확인할 수 없습니다.",
  DEV_PORT_STILL_OWNED: "개발 서버의 기존 웹 포트가 사용 중이어서 전환하지 못했습니다.",
  DEV_COMMAND_FAILED: "개발 서버의 승인된 배포 명령이 실패했습니다.",
  DEV_TASK_ACTION_INVALID: "개발 서버 자동 시작 작업의 설정이 달라 배포를 중지했습니다.",
  BACKUP_SELECTION_INVALID: "선택한 백업 항목이 올바르지 않아 배포를 중지했습니다.",
  DATABASE_BACKUP_NOT_CONFIGURED: "이 프로젝트에는 DB 백업 설정이 없어 DB 선택을 사용할 수 없습니다.",
  DATABASE_BACKUP_FAILED: "운영 DB 백업에 실패해 배포를 중지했습니다.",
  DB_BACKUP_BUSY: "다른 DB 백업이 실행 중이어서 배포를 중지했습니다. 완료 후 다시 요청해 주세요.",
  SOURCE_BACKUP_HASH_MISMATCH: "운영 소스 백업의 검증값이 달라 배포를 중지했습니다.",
  RELEASE_COMMAND_FAILED: "운영 전환 단계에서 중지됐습니다. 배포 기록을 확인해 주세요.",
  ACTIVATION_FAILED_RESTORED: "운영 전환에 실패해 이전 버전으로 복구했습니다.",
  RECOVERY_REQUIRES_OPERATOR: "자동 복구를 끝내지 못했습니다. 운영 상태를 확인해야 합니다.",
  ROLLBACK_NOT_ALLOWED: "현재 배포 상태에서 이전 버전 복구를 요청할 수 없습니다.",
  JOB_INVALID: "\uC791\uC5C5 \uC815\uBCF4\uAC00 \uC798\uBABB\uB418\uC5B4 \uC2E4\uD589\uC744 \uBA48\uCDB0\uC2B5\uB2C8\uB2E4.",
  WORKER_CONFIG_MISSING: "\uBE4C\uB4DC \uC2E4\uD589 \uC124\uC815 \uD30C\uC77C\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.",
  WORKER_CONFIG_INVALID: "\uBE4C\uB4DC \uC2E4\uD589 \uC124\uC815\uC744 \uC77D\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.",
  TARGET_NOT_APPROVED: "\uC774 \uD504\uB85C\uC81D\uD2B8\uC758 \uBC30\uD3EC \uB300\uC0C1\uC774 \uB4F1\uB85D\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.",
  SOURCE_NOT_APPROVED: "\uC18C\uC2A4 \uD3F4\uB354\uAC00 \uC2B9\uC778\uB41C \uACF5\uC720 \uBC94\uC704 \uBC16\uC785\uB2C8\uB2E4.",
  BUILD_ADAPTER_MISSING: "\uBE4C\uB4DC \uB3C4\uAD6C\uAC00 \uC5F0\uACB0\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4.",
  SOURCE_CHECKOUT_FAILED: "\uC9C0\uC815\uD55C Git \uBC84\uC804\uC744 \uAC00\uC838\uC624\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.",
  REVISION_MISMATCH: "\uAC00\uC838\uC628 Git \uBC84\uC804\uC774 \uC9C0\uC815\uD55C \uBC88\uD638\uC640 \uB2E4\uB985\uB2C8\uB2E4.",
  LOCAL_BUILD_STEP_FAILED: "\uD615\uC2DD \uAC80\uC0AC \uB610\uB294 Next.js \uBE4C\uB4DC\uAC00 \uC2E4\uD328\uD588\uC2B5\uB2C8\uB2E4.",
  BUILD_FAILED: "\uBE4C\uB4DC\uAC00 \uC2E4\uD328\uD588\uC2B5\uB2C8\uB2E4.",
  WORKER_INTERRUPTED: "\uC2E4\uD589\uAE30\uAC00 \uC885\uB8CC\uB418\uC5B4 \uBE4C\uB4DC\uAC00 \uC911\uB2E8\uB410\uC2B5\uB2C8\uB2E4.",
};

function assertRoot(root) {
  const resolved = path.resolve(root).toLowerCase();
  if (!resolved.startsWith("c:\\forestdeploy\\") || resolved.includes("..")) throw Error("WORK_ROOT_INVALID");
  return path.resolve(root);
}

export function assertBuildRoot(root) {
  const resolved = path.resolve(root);
  if (resolved.toLowerCase() !== path.resolve("D:/ForestFiles/ForestDeploy/builds").toLowerCase())
    throw Error("BUILD_ROOT_INVALID");
  return resolved;
}

export function approvedSource(id, source) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || typeof source !== "string") return false;
  return source.toLowerCase() === `\\\\192.168.0.2\\forestsource\\${id}`.toLowerCase() ||
    source.toLowerCase() === `\\\\192.168.0.2\\forestsource-${id}`.toLowerCase();
}

export function buildPublicEnvironment(target, project, developmentEnv) {
  if (target === "dev") {
    if (!developmentEnv?.publicEnv) throw Error("DEVELOPMENT_PUBLIC_ENV_INVALID");
    return developmentEnv.publicEnv;
  }
  return project.publicEnv ?? {};
}

function update(file, job, status, code, extra = {}) {
  const next = { ...job, ...progressForJob(job), ...extra, status, updatedAt: new Date().toISOString() };
  Object.assign(next, progressForJob(next));
  delete next.availableMemoryGiB;
  delete next.requiredMemoryGiB;
  if ((status === "syncing" || status === "committing" || status === "building" || job.operation === "rollback" && status === "activating") && !next.startedAt) next.startedAt = next.updatedAt;
  if (["built", "deployed", "rolled_back", "blocked_configuration", "failed"].includes(status)) next.finishedAt = next.updatedAt;
  if (code) { next.reasonCode = code; next.message = reasonText[code] ?? reasonText.BUILD_FAILED; }
  else { delete next.reasonCode; delete next.message; }
  if (code && next.consistencyStatus === 'review-required') next.message += ' Git 소스와 운영 실행본의 버전이 다를 수 있으므로 확인이 필요합니다.';
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(next));
  fs.renameSync(temporary, file);
  return next;
}

function command(exe, args, cwd) {
  const env = Object.fromEntries(["SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "HOMEDRIVE", "HOMEPATH"]
    .filter((name) => process.env[name]).map((name) => [name, process.env[name]]));
  env.PATH = `${path.dirname(git)};${process.env.PATH ?? ""}`;
  env.GIT_TERMINAL_PROMPT = "0";
  const result = spawnSync(exe, args, {
    cwd, encoding: "utf8", windowsHide: true, timeout: 10 * 60_000,
    env, maxBuffer: 1024 * 1024,
  });
  if (result.error || result.status !== 0) throw Error("SOURCE_CHECKOUT_FAILED");
  return result.stdout.trim();
}

export function resolveBuildRepository(project, target) {
  if (target !== "prod" || project.targets?.prod?.activate !== true) return project.source;
  const checkout = project.targets.prod.gitSync?.checkouts?.[0];
  if (typeof checkout !== "string" || !path.isAbsolute(checkout)) throw Error("GIT_SYNC_CONFIG_REQUIRED");
  return checkout;
}

function approvedProject(job) {
  if (!fs.existsSync(configFile)) throw Error("WORKER_CONFIG_MISSING");
  const config = JSON.parse(fs.readFileSync(configFile, "utf8").replace(/^\uFEFF/, ""));
  const project = config.projects?.find((item) => item.id === job.projectId);
  if (!project || project.source !== job.source || project.targets?.[job.target]?.enabled !== true)
    throw Error("TARGET_NOT_APPROVED");
  if (job.target === "dev" && (job.projectId === "forest-deploy-web" || project.targets.dev.activate !== true))
    throw Error("DEVELOPMENT_TARGET_NOT_APPROVED");
  if (!approvedSource(job.projectId, project.source))
    throw Error("SOURCE_NOT_APPROVED");
  return project;
}

/** Called only after target approval and the shared operation gate, before checkout/build. */
export async function prepareJobRevision(job, project, save) {
  if (!job.autoCommit) return job;
  if (job.target !== "dev" || job.revision !== "" || project.id !== job.projectId || project.source !== job.source)
    throw Error("JOB_INVALID");
  job = save(job, "committing");
  const root = requireProject(job.projectId, [project]);
  const commit = await commitDevelopmentChanges(root, `Deploy ${job.projectId} to development (${job.id})`);
  if (!/^[a-f0-9]{40}$/.test(commit.revision)) throw Error("REVISION_MISMATCH");
  return save(job, "committing", commit);
}

export async function processNext() {
  const root = assertRoot(queueRoot);
  const jobsFolder = path.join(root, "jobs");
  if (!fs.existsSync(jobsFolder)) return { status: "empty" };
  const lock = path.join(root, "worker.lock");
  let lockFd;
  try { lockFd = fs.openSync(lock, "wx"); fs.writeSync(lockFd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })); }
  catch { return { status: "busy" }; }
  try {
    const entries = fs.readdirSync(jobsFolder).filter((name) => jobPattern.test(name)).flatMap((name) => {
      try { return [{ name, job: JSON.parse(fs.readFileSync(path.join(jobsFolder, name), "utf8")) }]; }
      catch { return []; }
    }).sort((a, b) => String(a.job.createdAt ?? "").localeCompare(String(b.job.createdAt ?? "")));
    for (const { name, job: initialJob } of entries) {
      const file = path.join(jobsFolder, name);
      let job = initialJob;
      if (!(["queued", "waiting_memory"].includes(job.status))) continue;
      const automatic = job.autoCommit === true && job.target === "dev" && !job.operation && job.revision === "";
      if ((job.autoCommit && !automatic) || (!automatic && !/^[a-f0-9]{40}$/.test(job.revision)) || !/^[A-Za-z0-9_-]{1,80}$/.test(job.projectId) ||
        !["dev", "prod"].includes(job.target) || job.id + ".json" !== name) {
        update(file, job, "failed", "JOB_INVALID");
        return { status: "failed", code: "JOB_INVALID" };
      }
      const reservation = reserveOperation('deploy', path.join(path.dirname(root), 'state', 'database-operation-gate'), { id: job.id });
      if (!reservation) return { status: 'busy', code: 'DATABASE_OPERATION_BUSY' };
      try {
      let project;
      try {
        project = approvedProject(job);
        if (job.operation === 'rollback') {
          if (!/^[0-9a-f-]{36}$/.test(job.rollbackOf ?? '')) throw Error('ROLLBACK_NOT_ALLOWED');
          const previous = JSON.parse(fs.readFileSync(path.join(jobsFolder, `${job.rollbackOf}.json`), 'utf8'));
          if (previous.status !== 'deployed' ||
            previous.projectId !== job.projectId || previous.release !== job.release || job.target !== 'prod') throw Error('ROLLBACK_NOT_ALLOWED');
          job = update(file, job, 'activating');
          executeRelease('Rollback', job.release, path.join(root, `${job.id}.log`));
          update(path.join(jobsFolder, `${previous.id}.json`), previous, 'rolled_back');
          update(file, job, 'rolled_back', undefined, { consistencyStatus: 'review-required' });
          return { status: 'rolled_back', id: job.id };
        }
        if (job.operation && job.operation !== 'deploy') throw Error('JOB_INVALID');
        if (job.target === 'prod') selectionForJob(job);
        if (job.target === 'dev' && (!job.backupSelection || typeof job.backupSelection.source !== 'boolean' || job.backupSelection.database !== false)) throw Error('BACKUP_SELECTION_INVALID');
        if (!fs.existsSync(git) || !fs.existsSync(buildModule)) throw Error("BUILD_ADAPTER_MISSING");
      } catch (error) {
        update(file, job, "blocked_configuration", /^[A-Z_]+$/.test(error.message) ? error.message : "WORKER_CONFIG_INVALID");
        return { status: "blocked_configuration", id: job.id };
      }
      const approvedBuildsRoot = assertBuildRoot(buildsRoot);
      const work = path.join(approvedBuildsRoot, job.id);
      // Edu documentation checks validate headers against the checkout folder name.
      const source = path.join(work, /^edu-ai-(admin|student|academy|parent)-web$/.test(job.projectId) ? job.projectId : "source");
      const output = path.join(work, "runtime");
      try {
        fs.mkdirSync(approvedBuildsRoot, { recursive: true });
        fs.mkdirSync(work, { recursive: false });
        const developmentEnv = job.target === "dev" ? fetchDevelopmentPublicEnv(job.projectId) : null;
        job = await prepareJobRevision(job, project, (current, status, extra) => update(file, current, status, undefined, extra));
        if (job.target === "prod" && project.targets.prod.activate === true) {
          job = update(file, job, "syncing", undefined, { consistencyStatus: 'review-required' });
          synchronizeProductionGit(git, project, job.revision);
        }
        job = update(file, job, "building");
        let result = null;
        if (job.target === "dev" && job.retryOf && /^[0-9a-f-]{36}$/.test(job.retryOf)) {
          let previous = null;
          try { previous = JSON.parse(fs.readFileSync(path.join(jobsFolder, `${job.retryOf}.json`), "utf8")); }
          catch { /* Missing or ineligible retry artifacts take the normal build path. */ }
          result = reuseVerifiedDevelopmentBuild(job, previous, developmentEnv.digest, output);
        }
        if (!result) {
          const buildRepository = resolveBuildRepository(project, job.target);
          command(git, ["clone", "--no-checkout", "--", buildRepository, source], work);
          command(git, ["-C", source, "cat-file", "-e", `${job.revision}^{commit}`], work);
          command(git, ["-C", source, "checkout", "--detach", job.revision], work);
          if (command(git, ["-C", source, "rev-parse", "HEAD"], work).toLowerCase() !== job.revision)
            throw Error("REVISION_MISMATCH");
          const { buildRuntime } = await import(pathToFileURL(buildModule).href);
          result = buildRuntime({ root: source, destination: output,
            publicEnv: buildPublicEnvironment(job.target, project, developmentEnv),
            dependencySource: job.projectId === "forest-deploy-web" ? "D:/ForestFiles/ForestDeploy/source" : undefined,
            log: path.join(work, "build.log"), verify: true });
        }
        if (job.target === "prod" && project.targets.prod.activate === true) {
          const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(p => [p.type, p.value]));
          const release = `${parts.year}${parts.month}${parts.day}-${parts.hour}${parts.minute}${parts.second}`;
          job = update(file, job, "packaging", undefined, { buildPath: output, buildId: result.buildId, release });
          const priorOperationId = process.env.FOREST_DEPLOY_OPERATION_ID;
          const priorOperationToken = process.env.FOREST_DEPLOY_OPERATION_TOKEN;
          process.env.FOREST_DEPLOY_OPERATION_ID = job.id;
          process.env.FOREST_DEPLOY_OPERATION_TOKEN = reservation.token;
          try { await prepareOperatingRelease(job, output, release, { onProgress: status => { job = update(file, job, status); } }); }
          finally {
            if (priorOperationId === undefined) delete process.env.FOREST_DEPLOY_OPERATION_ID;
            else process.env.FOREST_DEPLOY_OPERATION_ID = priorOperationId;
            if (priorOperationToken === undefined) delete process.env.FOREST_DEPLOY_OPERATION_TOKEN;
            else process.env.FOREST_DEPLOY_OPERATION_TOKEN = priorOperationToken;
          }
          verifyProductionGit(git, project, job.revision);
          job = update(file, job, "staging");
          executeRelease('Stage', release, path.join(work, 'release.log'));
          verifyProductionGit(git, project, job.revision);
          job = update(file, job, "activating");
          executeRelease('Activate', release, path.join(work, 'release.log'));
          verifyProductionGit(git, project, job.revision);
          const verification = await verifyActiveRelease(job, output);
          verifyProductionGit(git, project, job.revision);
          update(file, job, "deployed", undefined, { consistencyStatus: 'source-and-runtime-verified', verification });
          return { status: "deployed", id: job.id };
        }
        if (job.target === "dev") {
          job = update(file, job, "packaging", undefined, { buildPath: output, buildId: result.buildId, release: job.id });
          prepareDevelopmentRelease(job, output, result.buildId, developmentEnv.digest,
            { onProgress: status => { job = update(file, job, status); } });
          update(file, job, "deployed");
          return { status: "deployed", id: job.id };
        }
        update(file, job, "built", undefined, { buildPath: output, buildId: result.buildId });
        return { status: "built", id: job.id };
      } catch (error) {
        update(file, job, "failed", /^[A-Z_]+$/.test(error.message) ? error.message : "BUILD_FAILED");
        return { status: "failed", id: job.id };
      }
      } finally { reservation.release(); }
    }
    return { status: "empty" };
  } finally { fs.closeSync(lockFd); fs.unlinkSync(lock); }
}

// On startup, report interrupted jobs as failed. A live PID is never overridden.
export function repairStaleWorker() {
  const root = assertRoot(queueRoot);
  const lock = path.join(root, "worker.lock");
  if (fs.existsSync(lock)) {
    let owner;
    try { owner = JSON.parse(fs.readFileSync(lock, "utf8")); }
    catch { throw Error("LOCK_REVIEW_REQUIRED"); }
    if (!Number.isInteger(owner.pid) || owner.pid <= 0 || !owner.startedAt) throw Error("LOCK_REVIEW_REQUIRED");
    try { process.kill(owner.pid, 0); throw Error("WORKER_STILL_RUNNING"); }
    catch (error) { if (error.code !== "ESRCH") throw error; }
    fs.unlinkSync(lock);
  }
  let fd;
  try { fd = fs.openSync(lock, "wx"); }
  catch { throw Error("WORKER_STILL_RUNNING"); }
  let interrupted = 0;
  try {
    const jobsFolder = path.join(root, "jobs");
    if (fs.existsSync(jobsFolder)) for (const name of fs.readdirSync(jobsFolder).filter((value) => jobPattern.test(value))) {
      const file = path.join(jobsFolder, name);
      const job = JSON.parse(fs.readFileSync(file, "utf8"));
      if (["syncing", "committing", "building", "packaging", "backing_up", "staging", "activating"].includes(job.status)) { update(file, job, "failed", "WORKER_INTERRUPTED"); interrupted++; }
    }
    return { status: "repaired", interrupted };
  } finally { fs.closeSync(fd); fs.unlinkSync(lock); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const once = process.argv[2] === "--once";
  const repair = process.argv[2] === "--repair-stale";
  if (process.argv.length > (once || repair ? 3 : 2) || (process.argv[2] && !once && !repair)) {
    console.error("USAGE: build-worker.mjs [--once|--repair-stale]"); process.exitCode = 2;
  } else if (repair) {
    try { console.log(JSON.stringify(repairStaleWorker())); }
    catch (error) { console.log(JSON.stringify({ status: "failed", code: /^[A-Z_]+$/.test(error.message) ? error.message : "REPAIR_FAILED" })); process.exitCode = 1; }
  }
  else {
    if (fs.existsSync(assertRoot(queueRoot))) {
      try { repairStaleWorker(); }
      catch (error) { console.error(/^[A-Z_]+$/.test(error.message) ? error.message : 'REPAIR_FAILED'); process.exit(1); }
    }
    do {
    try { console.log(JSON.stringify(await processNext())); }
    catch { console.log(JSON.stringify({ status: "failed", code: "WORKER_ERROR" })); process.exitCode = 1; }
    if (!once) await new Promise((resolve) => setTimeout(resolve, 15_000));
    } while (!once);
  }
}
