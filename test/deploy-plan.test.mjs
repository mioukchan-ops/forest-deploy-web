import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === "./runtime-path" ? "./runtime-path.ts" : specifier, context);
} });
const { createDeployPlan, validatePlanInput } = await import("../src/lib/deploy-plan.ts");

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
  assert.ok(plan.checks.some((check) => check.status === "blocked"));
});

test("development plan needs an approved active target and a supported project", () => {
  const dir = mkdtempSync(join(tmpdir(), "forest-plan-"));
  try {
    const config = join(dir, "projects.json"), worker = join(dir, "worker.mjs"); writeFileSync(worker, "");
    const dong = { ...projects[0], id: "dongMng-web" }, own = { ...projects[0], id: "forest-deploy-web" };
    const revision = "a".repeat(40);
    const plan = (items, enabled, activate) => {
      writeFileSync(config, JSON.stringify({ projects: items.map(item => ({ id: item.id, source: item.source, targets: { dev: { enabled, activate } } })) }));
      return createDeployPlan({ projectId: items[0].id, target: "dev", revision }, items, config, worker);
    };
    assert.equal(plan([dong], false, true).ready, false);
    assert.equal(plan([dong], true, false).ready, false);
    const allowed = plan([dong], true, true); assert.equal(allowed.ready, true);
    assert.match(allowed.checks[1].detail, /127\.0\.0\.1:4720/);
    assert.equal(plan([own], true, true).ready, false);
    assert.equal(createDeployPlan({ projectId: dong.id, target: "dev", revision }, [dong], config, join(dir, "missing")).ready, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
