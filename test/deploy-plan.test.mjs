import test from "node:test";
import assert from "node:assert/strict";
import { createDeployPlan, validatePlanInput } from "../src/lib/deploy-plan.ts";

const projects = [{ id: "sample", name: "sample", source: "C:/source/sample", stack: "Node.js", configured: true, status: "ready", target: "C:/runtime/sample" }];

test("rejects invalid plan input", () => {
  assert.equal(validatePlanInput({ projectId: "../sample", target: "prod" }), null);
  assert.equal(validatePlanInput({ projectId: "sample", target: "other" }), null);
  assert.equal(createDeployPlan({ projectId: "../sample", target: "prod" }, projects).status, 400);
});

test("rejects unknown project", () => {
  assert.equal(createDeployPlan({ projectId: "missing", target: "prod" }, projects).status, 404);
});

test("known project remains blocked without runner and commit", () => {
  const plan = createDeployPlan({ projectId: "sample", target: "prod" }, projects);
  assert.equal(plan.ready, false);
  assert.equal(plan.checks.filter((check) => check.status === "blocked").length, 2);
});
