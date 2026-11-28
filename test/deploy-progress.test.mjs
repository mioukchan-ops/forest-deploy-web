import test from "node:test";
import assert from "node:assert/strict";
import { estimateForJob, progressForJob } from "../src/lib/deploy-progress.ts";

test("deployment progress follows completed stage transitions and preserves failure", () => {
  const stages = ["queued", "waiting_memory", "syncing", "building", "packaging", "backing_up", "staging", "activating", "deployed"];
  const percentages = stages.map(status => progressForJob({ status }).progressPercent);
  assert.deepEqual(percentages, [0, 5, 7, 10, 65, 75, 85, 95, 100]);
  assert.equal(progressForJob({ status: "built" }).progressPercent, 70);
  assert.deepEqual(progressForJob({ status: "failed", progressPercent: 85, progressStage: "staging" }),
    { progressPercent: 85, progressStage: "staging" });
  assert.equal(progressForJob({ status: "failed", progressPercent: 100 }).progressPercent, 0);
  assert.deepEqual(progressForJob({ status: "cancelled", progressPercent: 65, progressStage: "packaging" }),
    { progressPercent: 65, progressStage: "packaging" });
});

test("rollback uses its own stages", () => {
  assert.equal(progressForJob({ status: "activating", operation: "rollback" }).progressPercent, 50);
  assert.equal(progressForJob({ status: "rolled_back", operation: "rollback" }).progressPercent, 100);
  assert.equal(progressForJob({ status: "failed", operation: "rollback", progressPercent: 50, progressStage: "activating" }).progressPercent, 50);
});

test("ETA uses the latest five matching successes, excluding failures and invalid durations", () => {
  const job = { id: "new", projectId: "sample", target: "prod", operation: "deploy",
    backupSelection: { source: true, database: false }, status: "building", createdAt: "2026-10-24T12:00:00Z" };
  const completed = (id, seconds, changes = {}) => ({ ...job, id, status: "deployed",
    startedAt: "2026-10-24T11:00:00Z",
    finishedAt: new Date(Date.parse("2026-10-24T11:00:00Z") + seconds * 1000).toISOString(), ...changes });
  const matching = [completed("a", 40), completed("b", 60), completed("c", 80), completed("d", 100), completed("e", 120),
    completed("old", 999, { startedAt: "2026-10-23T11:00:00Z", finishedAt: "2026-10-23T11:16:39Z" })];
  assert.deepEqual(estimateForJob(job, matching), { estimatedDurationSeconds: 80, estimatedSampleCount: 5 });
  for (const status of ["queued", "waiting_memory"])
    assert.deepEqual(estimateForJob({ ...job, status }, matching), { estimatedDurationSeconds: 80, estimatedSampleCount: 5 });
  for (const status of ["built", "deployed", "rolled_back", "failed", "blocked_configuration", "cancelled"])
    assert.deepEqual(estimateForJob({ ...job, status }, matching), { estimatedDurationSeconds: null, estimatedSampleCount: 0 });
  assert.deepEqual(estimateForJob(job, matching.slice(0, 1)), { estimatedDurationSeconds: 40, estimatedSampleCount: 1 });
  assert.deepEqual(estimateForJob(job, matching.slice(0, 2)), { estimatedDurationSeconds: 50, estimatedSampleCount: 2 });
  for (const changes of [{ status: "failed" }, { status: "cancelled" }, { projectId: "other" },
    { backupSelection: { source: false, database: false } }, { target: "dev" }, { operation: "rollback" },
    { startedAt: "invalid" }, { finishedAt: "2026-10-25T00:00:00Z" }, { finishedAt: "2026-10-24T10:00:00Z" }]) {
    assert.deepEqual(estimateForJob(job, [completed("a", 40), completed("b", 60), completed("c", 80, changes)]),
      { estimatedDurationSeconds: 50, estimatedSampleCount: 2 });
    assert.deepEqual(estimateForJob(job, [completed("c", 80, changes)]),
      { estimatedDurationSeconds: null, estimatedSampleCount: 0 });
  }
  assert.deepEqual(estimateForJob({ ...job, operation: "rollback" }, matching), { estimatedDurationSeconds: null, estimatedSampleCount: 0 });
  assert.deepEqual(estimateForJob({ ...job, createdAt: "invalid" }, matching), { estimatedDurationSeconds: null, estimatedSampleCount: 0 });
  assert.deepEqual(estimateForJob(job, []), { estimatedDurationSeconds: null, estimatedSampleCount: 0 });
  const rollback = { ...job, operation: "rollback", backupSelection: undefined };
  assert.deepEqual(estimateForJob(rollback, [completed("rollback", 30, { ...rollback, id: "rollback", status: "rolled_back" })]),
    { estimatedDurationSeconds: 30, estimatedSampleCount: 1 });
});
