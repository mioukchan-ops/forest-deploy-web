import test from "node:test";
import assert from "node:assert/strict";
import { estimatedDurationSeconds, progressForJob } from "../src/lib/deploy-progress.ts";

test("deployment progress follows completed stage transitions and preserves failure", () => {
  const stages = ["queued", "waiting_memory", "building", "packaging", "backing_up", "staging", "activating", "deployed"];
  const percentages = stages.map(status => progressForJob({ status }).progressPercent);
  assert.deepEqual(percentages, [0, 5, 10, 65, 75, 85, 95, 100]);
  assert.equal(progressForJob({ status: "built" }).progressPercent, 70);
  assert.deepEqual(progressForJob({ status: "failed", progressPercent: 85, progressStage: "staging" }),
    { progressPercent: 85, progressStage: "staging" });
  assert.equal(progressForJob({ status: "failed", progressPercent: 100 }).progressPercent, 0);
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
  assert.equal(estimatedDurationSeconds(job, matching), 80);
  assert.equal(estimatedDurationSeconds({ ...job, status: "queued" }, matching), 80);
  assert.equal(estimatedDurationSeconds({ ...job, status: "built" }, matching), null);
  assert.equal(estimatedDurationSeconds({ ...job, status: "waiting_memory" }, matching), 80);
  assert.equal(estimatedDurationSeconds(job, matching.slice(0, 2)), null);
  assert.equal(estimatedDurationSeconds(job, [completed("a", 40), completed("b", 60), completed("c", 80, { status: "failed" })]), null);
  assert.equal(estimatedDurationSeconds(job, [completed("a", 40), completed("b", 60), completed("c", 80,
    { backupSelection: { source: false, database: false } })]), null);
  assert.equal(estimatedDurationSeconds(job, [completed("a", 40), completed("b", 60), completed("c", 80,
    { target: "dev" })]), null);
  assert.equal(estimatedDurationSeconds(job, [completed("a", 40), completed("b", 60), completed("c", 80,
    { startedAt: "invalid" })]), null);
  assert.equal(estimatedDurationSeconds(job, [completed("a", 40), completed("b", 60), completed("c", 80,
    { finishedAt: "2026-10-25T00:00:00Z" })]), null);
  assert.equal(estimatedDurationSeconds({ ...job, operation: "rollback" }, matching), null);
  assert.equal(estimatedDurationSeconds({ ...job, createdAt: "invalid" }, matching), null);
});
