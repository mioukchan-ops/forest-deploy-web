import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(["./backup-selection", "./runtime-path", "./database-control", "./admin-auth"].includes(specifier) ? specifier + ".ts" : specifier, context);
} });
const { readBackupStatuses } = await import("../src/lib/backup-status.ts");
import { writeBackupStatus } from "../tools/file-backup.mjs";

test("only verified metadata fields are returned; missing projects remain unconfigured", async () => {
  const directory = await mkdtemp(join(tmpdir(), "forest-backups-"));
  const previous = process.env.FOREST_DATABASE_BACKUP_STATUS_DIR;
  const previousFiles = process.env.FOREST_FILE_BACKUP_STATUS_DIR;
  const previousProjects = process.env.FOREST_RUNTIME_MAP;
  const previousConfig = process.env.FOREST_DATABASE_BACKUP_CONFIG_FILE;
  process.env.FOREST_DATABASE_BACKUP_CONFIG_FILE = join(directory, "database-config.json");
  process.env.FOREST_DATABASE_BACKUP_STATUS_DIR = directory;
  process.env.FOREST_FILE_BACKUP_STATUS_DIR = directory;
  process.env.FOREST_RUNTIME_MAP = join(directory, "projects.json");
  try {
    await writeFile(join(directory, "projects.json"), JSON.stringify([
      "dongMng-web", "edu-ai-admin-web", "edu-ai-student-web", "edu-ai-academy-web",
      "edu-ai-parent-web", "vastForest", "vastForest-erp",
    ].map((id) => ({ id }))));
    await writeFile(join(directory, "edu-ai.json"), JSON.stringify({
      version: 1, projectId: "edu-ai", state: "success", trigger: "manual", requestSource: "ai",
      lastSuccessAt: "2026-10-23T12:00:00Z", sizeBytes: 1024,
      sha256: "a".repeat(64), backupPath: "C:/secret/backup.dump", password: "hidden",
    }));
    writeBackupStatus({
      projectId: "vastForest", status: "verified", lastBackupAt: "2026-10-23T12:00:00Z",
      release: "abc123", sha256: "b".repeat(64), bytes: 2048,
      storageLocation: "operating-local", localVerified: true,
      backupHost: "DESKTOP-67ORG8L", archivePath: "C:/secret/source.zip",
    }, directory);
    const statuses = await readBackupStatuses();
    assert.equal(statuses.length, 8);
    assert.equal(statuses.find((item) => item.projectId === "edu-ai")?.state, "success");
    assert.equal(statuses.find((item) => item.projectId === "edu-ai")?.trigger, "manual");
    assert.equal(statuses.find((item) => item.projectId === "edu-ai")?.requestSource, "ai");
    assert.equal(statuses.find((item) => item.projectId === "edu-ai")?.hasSource, false);
    assert.equal(statuses.find((item) => item.projectId === "edu-ai-admin-web")?.hasSource, true);
    assert.equal(statuses.find((item) => item.projectId === "edu-ai-admin-web")?.hasDatabase, false);
    assert.equal(statuses.find((item) => item.projectId === "dongMng-web")?.state, "unconfigured");
    await writeFile(join(directory, "database-config.json"), JSON.stringify({ version: 1, scope: "production", adapter: "wsl-docker",
      distribution: "ForestLocalOps", expectedImage: "supabase/postgres:17.6.1.136",
      projects: [{ id: "dongMng-web", profile: "dongMng", container: "forest-local-production-dongmng-db" }] }));
    assert.equal((await readBackupStatuses()).find(item => item.projectId === "dongMng-web")?.state, "not_run");
    assert.equal(statuses.find((item) => item.projectId === "vastForest")?.source.status, "verified");
    assert.equal(statuses.find((item) => item.projectId === "vastForest")?.source.localVerified, true);
    assert.equal(statuses.find((item) => item.projectId === "dongMng-web")?.source.status, "not_run");
    assert.equal(JSON.stringify(statuses).includes("secret"), false);
    assert.equal(JSON.stringify(statuses).includes("hidden"), false);
    await writeFile(join(directory, "vastForest.json"), JSON.stringify({
      projectId: "vastForest", status: "verified", lastBackupAt: "2026-10-22T12:00:00Z",
      release: "older", sha256: "c".repeat(64), bytes: 1024, independentHost: true,
    }));
    const older = (await readBackupStatuses()).find((item) => item.projectId === "vastForest")?.source;
    assert.equal(older?.status, "verified");
    assert.equal(older?.localVerified, null);
    await writeFile(join(directory, "dongMng-web.json"), JSON.stringify({
      version: 1, projectId: "dongMng-web", state: "waiting", trigger: "deployment",
      releaseId: "20261023-170000", failureCode: "DB_BACKUP_BUSY",
    }));
    const waiting = (await readBackupStatuses()).find((item) => item.projectId === "dongMng-web");
    assert.equal(waiting?.state, "waiting");
    assert.equal(waiting?.trigger, "deployment");
    assert.equal(waiting?.failureCode, "DB_BACKUP_BUSY");
    await writeFile(join(directory, "edu-ai.json"), JSON.stringify({ version: 1, projectId: "edu-ai", state: "success" }));
    assert.equal((await readBackupStatuses()).find((item) => item.projectId === "edu-ai")?.state, "unavailable");
  } finally {
    if (previousConfig === undefined) delete process.env.FOREST_DATABASE_BACKUP_CONFIG_FILE;
    else process.env.FOREST_DATABASE_BACKUP_CONFIG_FILE = previousConfig;
    if (previous === undefined) delete process.env.FOREST_DATABASE_BACKUP_STATUS_DIR;
    else process.env.FOREST_DATABASE_BACKUP_STATUS_DIR = previous;
    if (previousFiles === undefined) delete process.env.FOREST_FILE_BACKUP_STATUS_DIR;
    else process.env.FOREST_FILE_BACKUP_STATUS_DIR = previousFiles;
    if (previousProjects === undefined) delete process.env.FOREST_RUNTIME_MAP;
    else process.env.FOREST_RUNTIME_MAP = previousProjects;
    await rm(directory, { recursive: true, force: true });
  }
});
