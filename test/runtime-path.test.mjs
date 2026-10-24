import test from "node:test";
import assert from "node:assert/strict";
import { operatingPath } from "../src/lib/runtime-path.ts";

test("operating paths derive from the actual Windows root and stay on C", () => {
  const saved = process.env.SystemRoot;
  try {
    process.env.SystemRoot = "C:\\Windows";
    assert.equal(operatingPath("ForestDeploy", "queue"), "C:\\ForestDeploy\\queue");
    assert.throws(() => operatingPath("ForestServer", ".."), /OPERATING_PATH_UNAVAILABLE/);
    process.env.SystemRoot = "D:\\Windows";
    assert.throws(() => operatingPath("ForestDeploy", "queue"), /OPERATING_PATH_UNAVAILABLE/);
    delete process.env.SystemRoot;
    assert.throws(() => operatingPath("ForestDeploy", "queue"), /OPERATING_PATH_UNAVAILABLE/);
  } finally {
    if (saved === undefined) delete process.env.SystemRoot;
    else process.env.SystemRoot = saved;
  }
});
