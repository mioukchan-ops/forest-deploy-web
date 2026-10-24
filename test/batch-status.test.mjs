import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === "./runtime-path" ? "./runtime-path.ts" : specifier, context);
} });
const { readBatchStatus } = await import("../src/lib/batch-status.ts");

test("returns safe live batch fields and marks old activity stale", async () => {
  const directory = await mkdtemp(join(tmpdir(), "batch-status-"));
  const previous = process.env.BATCH_STATUS_FILE;
  const file = join(directory, "status.json");
  process.env.BATCH_STATUS_FILE = file;
  try {
    const base = {
      state: "RUNNING",
      phase: "SUBJECT_ANALYSIS",
      stage: "SUBJECT_ANALYSIS_UNIT_SETTLED",
      subject: "LIFE_SCIENCE",
      year: 2022,
      ordinal: 15,
      worker_pid: process.pid,
      question_path: "C:/secret/source.pdf",
      question_sha256: "secret-hash",
    };
    await writeFile(file, JSON.stringify({ ...base, last_activity_at_utc: new Date().toISOString() }));
    const live = await readBatchStatus();
    assert.equal(live.available, true);
    assert.equal(live.stale, false);
    assert.equal(live.workerAlive, true);
    assert.equal(live.ordinal, 15);
    assert.equal(JSON.stringify(live).includes("secret"), false);

    await writeFile(file, JSON.stringify({ ...base, last_activity_at_utc: "2020-01-01T00:00:00Z" }));
    assert.equal((await readBatchStatus()).stale, true);

    await writeFile(file, "invalid json");
    assert.deepEqual(Object.keys(await readBatchStatus()).sort(), ["available", "checkedAt", "operationalState", "stale"]);
  } finally {
    if (previous === undefined) delete process.env.BATCH_STATUS_FILE;
    else process.env.BATCH_STATUS_FILE = previous;
    await rm(directory, { recursive: true, force: true });
  }
});

test("active run pointer selects only a validated run and exposes a safe blocked summary", async () => {
  const directory = await mkdtemp(join(tmpdir(), "batch-active-"));
  const previousFile = process.env.BATCH_STATUS_FILE;
  const previousRoot = process.env.BATCH_RUN_ROOT;
  const previousPointer = process.env.BATCH_ACTIVE_RUN_FILE;
  delete process.env.BATCH_STATUS_FILE;
  process.env.BATCH_RUN_ROOT = directory;
  const pointerFile = join(directory, "active_run.json");
  process.env.BATCH_ACTIVE_RUN_FILE = pointerFile;
  const run = join(directory, "pdf_operating_resume_20261023_r26");
  try {
    await mkdir(run);
    await writeFile(pointerFile, JSON.stringify({ run_directory: run }));
    await writeFile(join(run, "monitor_status.json"), JSON.stringify({
      state: "BLOCKED", failure_code: "PDF_QUESTION_BOUNDARY_AMBIGUOUS",
      at_utc: "2026-10-23T08:17:25Z", subject: "LIFE_SCIENCE", year: 2022,
      last_activity_at_utc: "2026-10-23T08:17:00Z", question_path: "C:/secret.pdf",
      diagnostic_stack: ["secret"], worker_pid: 99999999,
    }));
    const result = await readBatchStatus();
    assert.equal(result.available, true);
    assert.equal(result.operationalState, "error");
    assert.equal(result.failureCode, "PDF_QUESTION_BOUNDARY_AMBIGUOUS");
    assert.equal(result.stoppedAt, "2026-10-23T08:17:25Z");
    assert.equal(JSON.stringify(result).includes("secret"), false);
    await writeFile(pointerFile, JSON.stringify({ run_directory: directory }));
    assert.equal((await readBatchStatus()).available, false);
    await writeFile(pointerFile, JSON.stringify({ run_directory: join(tmpdir(), "pdf_operating_resume_20261023_r99") }));
    assert.equal((await readBatchStatus()).available, false);
  } finally {
    if (previousFile === undefined) delete process.env.BATCH_STATUS_FILE; else process.env.BATCH_STATUS_FILE = previousFile;
    if (previousRoot === undefined) delete process.env.BATCH_RUN_ROOT; else process.env.BATCH_RUN_ROOT = previousRoot;
    if (previousPointer === undefined) delete process.env.BATCH_ACTIVE_RUN_FILE; else process.env.BATCH_ACTIVE_RUN_FILE = previousPointer;
    await rm(directory, { recursive: true, force: true });
  }
});

test("boot guard pointer follows the current run and rejects paths outside the artifact root", async () => {
  const directory = await mkdtemp(join(tmpdir(), "batch-guard-"));
  const original = {
    status: process.env.BATCH_STATUS_FILE,
    root: process.env.BATCH_RUN_ROOT,
    pointer: process.env.BATCH_ACTIVE_RUN_FILE,
    guard: process.env.BATCH_AUTOSTART_STATUS_FILE,
  };
  delete process.env.BATCH_STATUS_FILE;
  delete process.env.BATCH_ACTIVE_RUN_FILE;
  process.env.BATCH_RUN_ROOT = directory;
  const guardFile = join(directory, "guard.json");
  process.env.BATCH_AUTOSTART_STATUS_FILE = guardFile;
  const pointerFile = join(directory, "review", "active_run.json");
  const run = join(directory, "pdf_operating_resume_20261024_r27");
  try {
    await mkdir(join(directory, "review"));
    await mkdir(run);
    await writeFile(pointerFile, JSON.stringify({ run_directory: run }));
    await writeFile(guardFile, JSON.stringify({ active_run_file: pointerFile }));
    await writeFile(join(run, "monitor_status.json"), JSON.stringify({
      state: "RUNNING", last_activity_at_utc: new Date().toISOString(), worker_pid: process.pid,
    }));
    assert.equal((await readBatchStatus()).operationalState, "running");
    await writeFile(guardFile, JSON.stringify({ active_run_file: join(tmpdir(), "active_run.json") }));
    assert.equal((await readBatchStatus()).available, false);
  } finally {
    for (const [name, value] of Object.entries({
      BATCH_STATUS_FILE: original.status, BATCH_RUN_ROOT: original.root,
      BATCH_ACTIVE_RUN_FILE: original.pointer, BATCH_AUTOSTART_STATUS_FILE: original.guard,
    })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
    await rm(directory, { recursive: true, force: true });
  }
});
