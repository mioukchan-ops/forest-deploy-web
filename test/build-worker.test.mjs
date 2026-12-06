import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const fixtureRoot = path.join("C:/ForestDeploy", `worker-test-${randomUUID()}`);
const root = path.join(fixtureRoot, "queue");
process.env.FOREST_DEPLOY_QUEUE_ROOT = root;
process.env.FOREST_DEPLOY_WORKER_CONFIG = path.join(root, "config.json");
// Stop before any checkout/build while proving legacy memory-wait jobs advance.
process.env.FOREST_DEPLOY_BUILDS_ROOT = path.join(root, "not-an-approved-build-root");
const { processNext, repairStaleWorker, approvedSource, assertBuildRoot, buildPublicEnvironment, prepareJobRevision, resolveBuildRepository } = await import("../tools/build-worker.mjs");

test("accepts only the mapped project's own source share and fixed D build root", () => {
  assert.notEqual(path.dirname(root), path.resolve("C:/ForestDeploy"), "fixture operation gate must never use production state");
  assert.equal(approvedSource("forest-deploy-web", "\\\\192.168.0.2\\ForestSource-forest-deploy-web"), true);
  assert.equal(approvedSource("edu-ai-admin-web", "\\\\192.168.0.2\\ForestSource\\edu-ai-admin-web"), true);
  assert.equal(approvedSource("forest-deploy-web", "\\\\192.168.0.2\\ForestSource-other"), false);
  assert.equal(approvedSource("forest-deploy-web", "\\\\192.168.0.3\\ForestSource-forest-deploy-web"), false);
  assert.equal(approvedSource("../escape", "\\\\192.168.0.2\\ForestSource-../escape"), false);
  assert.equal(assertBuildRoot("D:/ForestFiles/ForestDeploy/builds"), path.resolve("D:/ForestFiles/ForestDeploy/builds"));
  assert.throws(() => assertBuildRoot("C:/ForestDeploy/builds"), /BUILD_ROOT_INVALID/);
  assert.throws(() => assertBuildRoot("D:/ForestFiles/ForestDeploy/builds/other"), /BUILD_ROOT_INVALID/);
});

test("production builds clone only from the synchronized local checkout", () => {
  const source = "\\\\192.168.0.2\\ForestSource-edu-ai-student-web";
  const checkout = "D:/ForestGit/edu-ai-student-web";
  const project = { source, targets: { prod: { activate: true, gitSync: { checkouts: [checkout] } } } };
  assert.equal(resolveBuildRepository(project, "prod"), checkout);
  assert.equal(resolveBuildRepository(project, "dev"), source);
  assert.equal(resolveBuildRepository({ source, targets: { prod: { activate: false } } }, "prod"), source);
  assert.throws(() => resolveBuildRepository({ source, targets: { prod: { activate: true, gitSync: { checkouts: [] } } } }, "prod"), /GIT_SYNC_CONFIG_REQUIRED/);
});

test("development builds use receiver settings and never fall back to production public env", () => {
  const project = { publicEnv: { APP_ORIGIN: 'https://production.example.invalid' } };
  const development = { publicEnv: { APP_ORIGIN: 'http://127.0.0.1:4701' } };
  assert.equal(buildPublicEnvironment('dev', project, development).APP_ORIGIN, 'http://127.0.0.1:4701');
  assert.equal(buildPublicEnvironment('prod', project, development).APP_ORIGIN, 'https://production.example.invalid');
  assert.throws(() => buildPublicEnvironment('dev', project, null), /DEVELOPMENT_PUBLIC_ENV_INVALID/);
});

test("legacy memory-wait jobs advance and interrupted jobs retain their failure reason", async () => {
  assert.ok(path.resolve(root).toLowerCase().startsWith("c:\\forestdeploy\\worker-test-"));
  const id = randomUUID();
  const job = { id, projectId: "edu-ai-admin-web", target: "prod", revision: "a".repeat(40),
    source: "\\\\192.168.0.2\\ForestSource\\edu-ai-admin-web", requestSource: "web",
    status: "waiting_memory", requiredMemoryGiB: 8, availableMemoryGiB: 0,
    createdAt: "2026-10-23T00:00:00.000Z", updatedAt: "2026-10-23T00:00:00.000Z" };
  try {
    fs.mkdirSync(path.join(root, "jobs"), { recursive: true });
    fs.writeFileSync(path.join(root, "jobs", `${id}.json`), JSON.stringify(job));
    fs.writeFileSync(path.join(root, "config.json"), JSON.stringify({ projects: [{ id: job.projectId,
      source: job.source, targets: { prod: { enabled: true } }, publicEnv: {} }] }));
    if (fs.existsSync('C:/ForestServer/runtime/mingit/cmd/git.exe') && fs.existsSync('C:/ForestDeploy/tools/build-runtime.mjs')) {
      await assert.rejects(processNext(), /BUILD_ROOT_INVALID/);
    } else {
      // Development PCs do not carry the operating worker's build adapter.
      assert.equal((await processNext()).status, 'blocked_configuration');
    }
    assert.equal(fs.existsSync(path.join(root, "worker.lock")), false);
    fs.writeFileSync(path.join(root, "jobs", `${id}.json`), JSON.stringify({ ...job, status: "building" }));
    fs.writeFileSync(path.join(root, "worker.lock"), JSON.stringify({ pid: 2147483647, startedAt: "2026-10-23T00:00:00.000Z" }));
    const repaired = repairStaleWorker();
    assert.equal(repaired.interrupted, 1);
    const interrupted = JSON.parse(fs.readFileSync(path.join(root, "jobs", `${id}.json`), "utf8"));
    assert.equal(interrupted.reasonCode, "WORKER_INTERRUPTED");
    assert.equal(interrupted.status, "failed");
    assert.equal(interrupted.progressPercent, 10);
    assert.equal(interrupted.progressStage, "building");
    assert.ok(interrupted.finishedAt);
    assert.equal(interrupted.requiredMemoryGiB, undefined);
    assert.equal(interrupted.availableMemoryGiB, undefined);
  } finally { fs.rmSync(fixtureRoot, { recursive: true, force: true }); }
});

test("invalid or unavailable backup selection stops before checkout and keeps a safe reason", async () => {
  const id = randomUUID();
  const source = "\\\\192.168.0.2\\ForestSource-forest-deploy-web";
  const job = { id, projectId: "forest-deploy-web", target: "prod", revision: "a".repeat(40),
    source, requestSource: "web", backupSelection: { source: false, database: true },
    status: "queued", createdAt: "2026-10-24T00:00:00.000Z", updatedAt: "2026-10-24T00:00:00.000Z" };
  try {
    fs.mkdirSync(path.join(root, "jobs"), { recursive: true });
    fs.writeFileSync(path.join(root, "jobs", `${id}.json`), JSON.stringify(job));
    fs.writeFileSync(path.join(root, "config.json"), JSON.stringify({ projects: [{ id: job.projectId,
      source, targets: { prod: { enabled: true, activate: true } } }] }));
    const result = await processNext();
    assert.equal(result.status, "blocked_configuration");
    const recorded = JSON.parse(fs.readFileSync(path.join(root, "jobs", `${id}.json`), "utf8"));
    assert.equal(recorded.reasonCode, "DATABASE_BACKUP_NOT_CONFIGURED");
    assert.equal(recorded.message.includes("DB 백업 설정"), true);
    assert.equal(fs.existsSync(path.join(root, "worker.lock")), false);
  } finally { fs.rmSync(fixtureRoot, { recursive: true, force: true }); }
});

test("development target without explicit enabled activation is blocked before checkout", async () => {
  const id = randomUUID();
  const source = "\\\\192.168.0.2\\ForestSource-edu-ai-admin-web";
  const job = { id, projectId: "edu-ai-admin-web", target: "dev", revision: "a".repeat(40),
    source, backupSelection: { source: false, database: false }, requestSource: "web",
    status: "queued", createdAt: "2026-10-24T00:00:00.000Z", updatedAt: "2026-10-24T00:00:00.000Z" };
  try {
    fs.mkdirSync(path.join(root, "jobs"), { recursive: true });
    fs.writeFileSync(path.join(root, "jobs", `${id}.json`), JSON.stringify(job));
    fs.writeFileSync(path.join(root, "config.json"), JSON.stringify({ projects: [{ id: job.projectId,
      source, targets: { prod: { enabled: true, activate: true }, dev: { enabled: true } },
      publicEnv: { APP_ORIGIN: 'https://production.example.invalid' } }] }));
    assert.equal((await processNext()).status, "blocked_configuration");
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "jobs", `${id}.json`), "utf8")).reasonCode,
      "DEVELOPMENT_TARGET_NOT_APPROVED");
    assert.equal(fs.existsSync(path.join(root, "not-an-approved-build-root")), false);
  } finally { fs.rmSync(fixtureRoot, { recursive: true, force: true }); }
});

test('automatic commit rejects production and survives interruption with its visible stage', async () => {
  await assert.rejects(prepareJobRevision({autoCommit:true,target:'prod',revision:''},{},()=>assert.fail('must not save')),/JOB_INVALID/);
  const id=randomUUID(),file=path.join(root,'jobs',id+'.json');
  try {
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,JSON.stringify({id,projectId:'sample',target:'dev',autoCommit:true,revision:'',status:'committing',progressPercent:5,progressStage:'committing'}));
    assert.equal(repairStaleWorker().interrupted,1);
    const job=JSON.parse(fs.readFileSync(file,'utf8'));
    assert.equal(job.status,'failed');assert.equal(job.progressPercent,5);assert.equal(job.progressStage,'committing');
    assert.equal(job.reasonCode,'WORKER_INTERRUPTED');
  } finally { fs.rmSync(fixtureRoot,{recursive:true,force:true}); }
});

test('interrupted Git synchronization is marked failed and requires consistency review', () => {
  const id = randomUUID(), file = path.join(root, 'jobs', `${id}.json`);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ id, projectId: 'sample', target: 'prod', status: 'syncing', consistencyStatus: 'review-required' }));
    assert.equal(repairStaleWorker().interrupted, 1);
    const job = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(job.status, 'failed');
    assert.equal(job.reasonCode, 'WORKER_INTERRUPTED');
    assert.equal(job.consistencyStatus, 'review-required');
    assert.match(job.message, /버전이 다를 수/);
  } finally { fs.rmSync(fixtureRoot, { recursive: true, force: true }); }
});
