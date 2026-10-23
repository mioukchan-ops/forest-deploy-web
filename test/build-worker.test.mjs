import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const root = path.join("C:/ForestDeploy", `worker-test-${randomUUID()}`);
process.env.FOREST_DEPLOY_QUEUE_ROOT = root;
process.env.FOREST_DEPLOY_WORKER_CONFIG = path.join(root, "config.json");
// Stop before any checkout/build while proving legacy memory-wait jobs advance.
process.env.FOREST_DEPLOY_BUILDS_ROOT = path.join(root, "not-an-approved-build-root");
const { processNext, repairStaleWorker, approvedSource, assertBuildRoot } = await import("../tools/build-worker.mjs");

test("accepts only the mapped project's own source share and fixed D build root", () => {
  assert.equal(approvedSource("forest-deploy-web", "\\\\192.168.0.2\\ForestSource-forest-deploy-web"), true);
  assert.equal(approvedSource("edu-ai-admin-web", "\\\\192.168.0.2\\ForestSource\\edu-ai-admin-web"), true);
  assert.equal(approvedSource("forest-deploy-web", "\\\\192.168.0.2\\ForestSource-other"), false);
  assert.equal(approvedSource("forest-deploy-web", "\\\\192.168.0.3\\ForestSource-forest-deploy-web"), false);
  assert.equal(approvedSource("../escape", "\\\\192.168.0.2\\ForestSource-../escape"), false);
  assert.equal(assertBuildRoot("D:/ForestFiles/ForestDeploy/builds"), path.resolve("D:/ForestFiles/ForestDeploy/builds"));
  assert.throws(() => assertBuildRoot("C:/ForestDeploy/builds"), /BUILD_ROOT_INVALID/);
  assert.throws(() => assertBuildRoot("D:/ForestFiles/ForestDeploy/builds/other"), /BUILD_ROOT_INVALID/);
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
    await assert.rejects(processNext(), /BUILD_ROOT_INVALID/);
    assert.equal(fs.existsSync(path.join(root, "worker.lock")), false);
    fs.writeFileSync(path.join(root, "jobs", `${id}.json`), JSON.stringify({ ...job, status: "building" }));
    fs.writeFileSync(path.join(root, "worker.lock"), JSON.stringify({ pid: 2147483647, startedAt: "2026-10-23T00:00:00.000Z" }));
    const repaired = repairStaleWorker();
    assert.equal(repaired.interrupted, 1);
    const interrupted = JSON.parse(fs.readFileSync(path.join(root, "jobs", `${id}.json`), "utf8"));
    assert.equal(interrupted.reasonCode, "WORKER_INTERRUPTED");
    assert.equal(interrupted.status, "failed");
    assert.ok(interrupted.finishedAt);
    assert.equal(interrupted.requiredMemoryGiB, undefined);
    assert.equal(interrupted.availableMemoryGiB, undefined);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
