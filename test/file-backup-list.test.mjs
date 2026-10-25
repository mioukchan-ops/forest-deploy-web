import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(["./backup-status", "./backup-selection", "./runtime-path", "./database-control", "./admin-auth"].includes(specifier) ? specifier + ".ts" : specifier, context);
} });
const { readProjectSourceArchives, parseDevelopmentArchives, readSourceBackupListing } = await import("../src/lib/file-backup-list.ts");

test("operating source list includes only tool receipts with an existing same-size archive", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-file-list-"));
  try {
    const folder = join(root, "vastForest", "소스", "2026-10-24");
    await mkdir(folder, { recursive: true });
    const release = "20261024-120000", sha256 = "a".repeat(64);
    await writeFile(join(folder, `${release}.tgz`), "archive");
    await writeFile(join(folder, `${release}.receipt.json`), JSON.stringify({ tool: "forest-deploy-file-backup",
      version: 1, project: "vastForest", release, sha256, bytes: 7 }));
    await writeFile(join(folder, "20261024-130000.receipt.json"), JSON.stringify({ tool: "forest-deploy-file-backup",
      version: 1, project: "vastForest", release: "20261024-130000", sha256, bytes: 7 }));
    assert.deepEqual(await readProjectSourceArchives(root, "vastForest"), [{ release, date: "2026-10-24", bytes: 7, sha256, fileLocation: join(folder, `${release}.tgz`) }]);
    assert.deepEqual(await readProjectSourceArchives(root, "../vastForest"), []);
    try {
      await symlink(join(folder, `${release}.tgz`), join(folder, "20261024-140000.tgz"));
      await writeFile(join(folder, "20261024-140000.receipt.json"), JSON.stringify({ tool: "forest-deploy-file-backup",
        version: 1, project: "vastForest", release: "20261024-140000", sha256, bytes: 7 }));
      assert.equal((await readProjectSourceArchives(root, "vastForest")).length, 1);
    } catch (error) { if (error.code !== "EPERM") throw error; }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("development response rejects injected metadata and reports unavailable without claiming backups", async () => {
  const archive = { backupId: "22222222-2222-4222-8222-222222222222", release: "prior-release", date: "2026-10-24", createdAt: "2026-10-24T04:00:00Z", bytes: 12, sha256: "b".repeat(64) };
  const result = parseDevelopmentArchives({ status: "ok", backups: [{ projectId: "vastForest-erp", archives: [archive] }] });
  assert.equal(result[0].source.status, "verified");
  assert.equal(result[0].source.release, archive.release);
  assert.equal(result[0].source.lastBackupAt, archive.createdAt);
  assert.deepEqual(result[0].archives[0], { ...archive, archiveKind: "deployed-runtime", fileLocation: "D:\\개발 백업\\vastForest-erp\\소스\\2026-10-24\\130000-22222222-2222-4222-8222-222222222222\\source.tgz" });
  const original = parseDevelopmentArchives({ status: "ok", backups: [{ projectId: "vastForest-erp",
    archives: [{ ...archive, archiveKind: "original-source" }] }] });
  assert.equal(original[0].archives[0].archiveKind, "original-source");
  assert.throws(() => parseDevelopmentArchives({ status: "ok", backups: [{ projectId: "vastForest-erp",
    archives: [{ ...archive, archiveKind: "unknown" }] }] }), /DEV_BACKUP_RESPONSE_INVALID/);
  assert.throws(() => parseDevelopmentArchives({ status: "ok", backups: [{ projectId: "../escape", archives: [] }] }), /DEV_BACKUP_RESPONSE_INVALID/);
  assert.throws(() => parseDevelopmentArchives({ status: "ok", backups: [{ projectId: "vastForest-erp", archives: [{ ...archive, sha256: "bad" }] }] }), /DEV_BACKUP_RESPONSE_INVALID/);
  assert.throws(() => parseDevelopmentArchives({ status: "ok", backups: [{ projectId: "vastForest-erp", archives: [{ ...archive, backupId: "../escape" }] }] }), /DEV_BACKUP_RESPONSE_INVALID/);
  const offline = await readSourceBackupListing("dev", undefined, async () => { throw Error("SSH_OFFLINE"); });
  assert.deepEqual(offline, { target: "dev", availability: "unavailable", backups: [] });
});

test("operating verified status is downgraded when its archive is missing and restored when the matching file returns", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-file-list-"));
  const names = ["FOREST_DATABASE_BACKUP_STATUS_DIR", "FOREST_FILE_BACKUP_STATUS_DIR", "FOREST_RUNTIME_MAP", "FOREST_DATABASE_BACKUP_CONFIG_FILE"];
  const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    const statuses = join(root, "state"), folder = join(root, "vastForest", "소스", "2026-10-24");
    await mkdir(statuses); await mkdir(folder, { recursive: true });
    process.env.FOREST_DATABASE_BACKUP_STATUS_DIR = statuses; process.env.FOREST_FILE_BACKUP_STATUS_DIR = statuses;
    process.env.FOREST_RUNTIME_MAP = join(root, "projects.json"); process.env.FOREST_DATABASE_BACKUP_CONFIG_FILE = join(root, "unconfigured.json");
    await writeFile(join(root, "projects.json"), JSON.stringify([{ id: "vastForest" }]));
    const release = "20261024-120000", sha256 = "a".repeat(64);
    await writeFile(join(statuses, "vastForest.json"), JSON.stringify({ projectId: "vastForest", status: "verified", release,
      sha256, bytes: 7, lastBackupAt: "2026-10-24T03:00:00Z", localVerified: true, storageLocation: "operating-local" }));
    const missing = (await readSourceBackupListing("prod", root)).backups.find(row => row.projectId === "vastForest");
    assert.equal(missing.source.status, "unavailable"); assert.equal(missing.source.reasonCode, "BACKUP_ARCHIVE_MISSING");
    await writeFile(join(folder, `${release}.tgz`), "archive");
    await writeFile(join(folder, `${release}.receipt.json`), JSON.stringify({ tool: "forest-deploy-file-backup", version: 1,
      project: "vastForest", release, sha256, bytes: 7 }));
    const found = (await readSourceBackupListing("prod", root)).backups.find(row => row.projectId === "vastForest");
    assert.equal(found.source.status, "verified"); assert.equal(found.archives.length, 1);
    assert.equal(found.archives[0].fileLocation, join(folder, `${release}.tgz`));
  } finally {
    for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    await rm(root, { recursive: true, force: true });
  }
});
