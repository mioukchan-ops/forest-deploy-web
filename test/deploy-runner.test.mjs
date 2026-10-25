import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(["./deploy-plan", "./backup-selection", "./deploy-progress", "./runtime-path"].includes(specifier) ? specifier + ".ts" : specifier, context);
} });
const { authorized, validateRunInput, enqueueJob, listJobs, enqueueRollback } = await import("../src/lib/deploy-runner.ts");

const projects = [{ id: "sample", name: "sample", source: "C:/source/sample", stack: "Node.js", configured: true, status: "ready", target: "C:/runtime/sample" }];
const secret = "a".repeat(40);
const revision = "b".repeat(40);
const backupSelection = { source: false, database: false };

test("authentication rejects missing, short, and different byte-length tokens", () => {
  assert.equal(authorized(null, secret), false);
  assert.equal(authorized(secret, undefined), false);
  assert.equal(authorized("a".repeat(32), secret), false);
  assert.equal(authorized("\u00e9".repeat(40), secret), false);
  assert.equal(authorized(secret, secret), true);
});

test("rollback derives its release from a completed server job and preserves who requested it", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "forest-deploy-queue-"));
  try {
    assert.equal((await enqueueRollback('../outside', 'web', root)).code, 'ROLLBACK_INPUT_INVALID');
    const job = await enqueueJob({ projectId: 'sample', target: 'prod', revision, backupSelection }, projects, root);
    assert.equal((await enqueueRollback(job.id, 'web', root)).code, 'ROLLBACK_NOT_ALLOWED');
    await writeFile(path.join(root, 'jobs', job.id + '.json'), JSON.stringify({ ...job, status: 'deployed', release: '20261023-230000' }));
    const result = await enqueueRollback(job.id, 'ai', root);
    assert.equal(result.job.operation, 'rollback');
    assert.equal(result.job.release, '20261023-230000');
    assert.equal(result.job.rollbackOf, job.id);
    assert.equal(result.job.requestSource, 'ai');
  } finally {
    assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(root).startsWith('forest-deploy-queue-'));
    await rm(root, { recursive: true, force: true });
  }
});

test("request accepts only discovered IDs and SHA-1 revisions", () => {
  assert.equal(validateRunInput({ projectId: "../sample", target: "prod", revision }, projects).code, "RUN_INPUT_INVALID");
  assert.equal(validateRunInput({ projectId: "missing", target: "prod", revision }, projects).code, "PROJECT_UNKNOWN");
  assert.equal(validateRunInput({ projectId: "sample", target: "prod", revision: "HEAD" }, projects).code, "REVISION_REQUIRED");
  assert.equal(validateRunInput({ projectId: "sample", target: "prod", revision, backupSelection }, projects).revision, revision);
  const offline = projects.map(project => ({ ...project, sourceAvailable: false }));
  assert.equal(validateRunInput({ projectId: "sample", target: "prod", revision, backupSelection }, offline).code, "PROJECT_SOURCE_UNAVAILABLE");
  assert.equal(validateRunInput({ projectId: "sample", target: "dev", autoCommit: true, backupSelection }, offline).code, "PROJECT_SOURCE_UNAVAILABLE");
});

test("enqueue writes a read-only job record and status lists it", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "forest-deploy-queue-"));
  try {
    const job = await enqueueJob({ projectId: "sample", target: "prod", revision, backupSelection }, projects, root);
    assert.equal(job.status, "queued");
    assert.equal(job.progressPercent, 0);
    assert.equal(job.revision, revision);
    assert.equal(job.requestSource, "web");
    const jobs = await listJobs(25, root);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].id, job.id);
    assert.deepEqual(jobs[0].backupSelection, backupSelection);
    assert.equal((await enqueueJob({ projectId: "sample", target: "prod", revision, backupSelection, retryOf: job.id }, projects, root)).code, "RETRY_NOT_ALLOWED");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("status normalizes legacy job progress without implying success", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "forest-deploy-queue-"));
  try {
    const job = await enqueueJob({ projectId: "sample", target: "prod", revision, backupSelection }, projects, root);
    await writeFile(path.join(root, "jobs", `${job.id}.json`), JSON.stringify({ ...job, status: "packaging", progressPercent: undefined, progressStage: undefined }));
    assert.equal((await listJobs(25, root))[0].progressPercent, 65);
    await writeFile(path.join(root, "jobs", `${job.id}.json`), JSON.stringify({ ...job, status: "failed", progressPercent: undefined, progressStage: undefined }));
    assert.equal((await listJobs(25, root))[0].progressPercent, 0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("status estimates from complete history even when matching jobs are outside the latest fifty", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "forest-deploy-queue-"));
  try {
    const job = await enqueueJob({ projectId: "sample", target: "prod", revision, backupSelection }, projects, root);
    for (const [index, seconds] of [60, 90, 120].entries()) {
      const prior = await enqueueJob({ projectId: "sample", target: "prod", revision, backupSelection }, projects, root);
      await writeFile(path.join(root, "jobs", `${prior.id}.json`), JSON.stringify({ ...prior, status: "deployed",
        createdAt: `2026-10-23T0${index}:00:00Z`, startedAt: `2026-10-23T0${index}:00:00Z`,
        finishedAt: new Date(Date.parse(`2026-10-23T0${index}:00:00Z`) + seconds * 1000).toISOString() }));
    }
    for (let index = 0; index < 55; index++) {
      const other = await enqueueJob({ projectId: "sample", target: "dev", revision, backupSelection }, projects, root);
      await writeFile(path.join(root, "jobs", `${other.id}.json`), JSON.stringify({ ...other, status: "deployed", createdAt: "2026-10-24T00:00:00Z" }));
    }
    await writeFile(path.join(root, "jobs", `${job.id}.json`), JSON.stringify({ ...job, status: "building", startedAt: job.createdAt }));
    assert.equal((await listJobs(1, root))[0].id, job.id);
    assert.equal((await listJobs(1, root))[0].estimatedDurationSeconds, 90);
    assert.equal((await listJobs(1, root))[0].estimatedSampleCount, 3);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("project status opt-in retains older active and latest project/environment jobs without changing normal limits", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "forest-deploy-queue-"));
  try {
    const add = async (changes) => {
      const job = await enqueueJob({ projectId: "sample", target: "prod", revision, backupSelection }, projects, root);
      await writeFile(path.join(root, "jobs", `${job.id}.json`), JSON.stringify({ ...job, ...changes }));
      return job.id;
    };
    const active = await add({ status: "building", createdAt: "2026-10-01T00:00:00Z" });
    await add({ status: "cancelled", createdAt: "2026-10-01T00:01:00Z" });
    const latestDev = await add({ target: "dev", status: "deployed", createdAt: "2026-10-02T00:00:00Z" });
    await add({ target: "dev", status: "failed", createdAt: "2026-10-01T00:00:00Z" });
    const latestOther = await add({ projectId: "other", status: "failed", createdAt: "2026-10-03T00:00:00Z" });
    const recent = [];
    for (let index = 0; index < 30; index++)
      recent.push(await add({ status: "deployed", createdAt: new Date(Date.parse("2026-10-04T00:00:00Z") + index * 1000).toISOString() }));
    const normal = await listJobs(25, root);
    assert.equal(normal.length, 25);
    assert.deepEqual(normal.map(job => job.id), recent.slice(-25).reverse());
    const status = await listJobs(25, root, { includeProjectStatus: true });
    assert.deepEqual(status.map(job => job.id), [...recent.slice(-25).reverse(), latestOther, latestDev, active]);
    assert.equal(new Set(status.map(job => job.id)).size, status.length);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('backup choices must be explicit booleans and match the target/database capability', () => {
  const projectId='dongMng-web', supported=[{...projects[0],id:projectId}];
  for(const source of [false,true])for(const database of [false,true]){
    const result=validateRunInput({projectId,target:'prod',revision,backupSelection:{source,database}},supported);
    assert.deepEqual(result.backupSelection,{source,database});
  }
  for(const invalid of [undefined,null,{},true,{source:'false',database:false},{source:false,database:false,extra:true}])
    assert.equal(validateRunInput({projectId,target:'prod',revision,backupSelection:invalid},supported).code,'BACKUP_SELECTION_REQUIRED');
  assert.equal(validateRunInput({projectId:'sample',target:'prod',revision,backupSelection:{source:false,database:true}},projects).code,'DATABASE_BACKUP_NOT_AVAILABLE');
  assert.equal(validateRunInput({projectId,target:'dev',revision,backupSelection:{source:true,database:false}},supported).backupSelection.source,true);
  assert.equal(validateRunInput({projectId,target:'dev',revision,backupSelection:{source:false,database:true}},supported).code,'DATABASE_BACKUP_PRODUCTION_ONLY');
  assert.deepEqual(validateRunInput({projectId,target:'dev',revision,backupSelection},supported).backupSelection,backupSelection);
});

test('automatic commit is explicit, development-only, and never accepts a client revision', async () => {
  const input = {projectId:'sample',target:'dev',autoCommit:true,backupSelection};
  assert.equal(validateRunInput(input,projects).revision,'');
  assert.equal(validateRunInput({...input,target:'prod'},projects).code,'AUTO_COMMIT_DEVELOPMENT_ONLY');
  assert.equal(validateRunInput({...input,revision},projects).code,'AUTO_COMMIT_DEVELOPMENT_ONLY');
  assert.equal(validateRunInput({...input,autoCommit:'true'},projects).code,'RUN_INPUT_INVALID');
  assert.equal(validateRunInput({...input,backupSelection:{source:true,database:true}},projects).code,'DATABASE_BACKUP_PRODUCTION_ONLY');
  const root = await mkdtemp(path.join(os.tmpdir(),'forest-auto-queue-'));
  try {
    const requests = await Promise.all(Array.from({length:5},()=>enqueueJob(input,projects,root)));
    const accepted = requests.filter(item=>item.id);
    assert.equal(accepted.length,1);
    assert.equal(accepted[0].autoCommit,true);
    assert.equal(accepted[0].revision,'');
    assert.equal(requests.filter(item=>item.code==='DEPLOYMENT_ALREADY_ACTIVE').length,4);
    assert.equal((await enqueueJob({projectId:'sample',target:'prod',revision,backupSelection},projects,root)).code,'DEPLOYMENT_ALREADY_ACTIVE');
    const job=accepted[0];
    await writeFile(path.join(root,'jobs',job.id+'.json'),JSON.stringify({...job,status:'failed',progressStage:'committing',progressPercent:5}));
    const retry=await enqueueJob({...input,retryOf:job.id,source:'ai'},projects,root);
    assert.equal(retry.autoCommit,true);
    assert.equal(retry.requestSource,'ai');
    assert.equal(retry.retryOf,job.id);
    assert.equal((await listJobs(25,root)).length,2);
  } finally { await rm(root,{recursive:true,force:true}); }
});
