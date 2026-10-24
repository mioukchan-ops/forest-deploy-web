import test from "node:test";
import assert from "node:assert/strict";
import { targetStatus } from "../src/lib/project-deploy-status.ts";

const head = "a".repeat(40);
const clean = { state: "clean", head, changedFileCount: 0 };
const job = { id: "one", projectId: "sample", target: "prod", revision: head, status: "deployed",
  createdAt: "2026-10-23T00:00:00Z" };

test("source changes and last successful revision are distinguished", () => {
  assert.equal(targetStatus("sample", "prod", { ...clean, state: "changed", changedFileCount: 2 }, [job]).state, "changed");
  assert.equal(targetStatus("sample", "prod", clean, [job]).state, "same");
  assert.equal(targetStatus("sample", "prod", { ...clean, head: "b".repeat(40) }, [job]).state, "pending");
  assert.equal(targetStatus("sample", "dev", clean, [job]).state, "unknown");
  assert.equal(targetStatus("sample", "prod", clean, []).reason, "성공한 배포 기록이 없습니다.");
});

test("rollback or failed activation makes the current version uncertain", () => {
  const later = { ...job, id: "two", createdAt: "2026-10-24T00:00:00Z" };
  assert.equal(targetStatus("sample", "prod", clean, [job, { ...later, operation: "rollback", status: "rolled_back" }]).state, "unknown");
  assert.equal(targetStatus("sample", "prod", clean, [job, { ...later, status: "failed", progressStage: "activating" }]).state, "unknown");
  assert.equal(targetStatus("sample", "prod", clean, null).state, "unknown");
  assert.equal(targetStatus("sample", "prod", { state: "unknown", head: null, changedFileCount: null }, [job]).state, "unknown");
});
