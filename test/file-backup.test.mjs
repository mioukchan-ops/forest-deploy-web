import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createLocalArchive, verifyBackupArchive, validateOperatingSource,
  retentionCutoff, retentionCandidate, createBackupReceipt } from "../tools/file-backup.mjs";
import { writeBackupStatus, pruneLocalBackups, pruneOperatingBackups, copyToOperatingBackup, sha256 } from "../tools/file-backup.mjs";

test("creates and verifies a runtime archive from a temporary fixture", () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "forest-backup-test-"));
  try {
    const runtime = path.join(temp, "runtime");
    mkdirSync(path.join(runtime, ".next"), { recursive: true });
    writeFileSync(path.join(runtime, ".next", "BUILD_ID"), "fixture");
    writeFileSync(path.join(runtime, "server.js"), "console.log('ok')");
    writeFileSync(path.join(runtime, "\uD55C\uAE00 [route] file.txt"), "fixture");
    writeFileSync(path.join(runtime, ".env.production"), "PRIVATE_FIXTURE=1");
    const archive = path.join(temp, "backup", "runtime.tgz");
    const result = createLocalArchive(runtime, archive);
    assert.equal(result.sha256, verifyBackupArchive(archive).sha256);
    assert.ok(result.bytes > 0);
    const listed = spawnSync("tar.exe", ["-tzf", archive], { encoding: "utf8" });
    assert.equal(listed.status, 0);
    assert.equal(listed.stdout.includes(".env.production"), false);
    const extracted = path.join(temp, "extracted");
    mkdirSync(extracted);
    assert.equal(spawnSync("tar.exe", ["-xzf", archive, "-C", extracted]).status, 0);
    assert.equal(existsSync(path.join(extracted, "\uD55C\uAE00 [route] file.txt")), true);
    assert.throws(() => createLocalArchive(runtime, archive), /BACKUP_ALREADY_EXISTS/);
    assert.throws(() => createBackupReceipt({ projectId: "sample", release: "20261023-120000", directory: "releases/20261023-100000/projects/sample", registryHash: "a".repeat(64), archive, local: result }), /LOCAL_BACKUP_REQUIRED/);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test("copies archive to the operating backup volume with verified local proof", () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "forest-backup-local-"));
  try {
    const archive = path.join(temp, "source.tgz");
    writeFileSync(archive, "fixture");
    const result = copyToOperatingBackup(archive, "sample", "20261023-120000", sha256(archive), path.join(temp, "D-backup"));
    assert.equal(result.storageLocation, "operating-local");
    assert.equal(result.sha256, sha256(result.path));
    assert.equal(result.bytes, 7);
    const receipt = createBackupReceipt({ projectId: "sample", release: "20261023-120000",
      directory: "releases/20261023-100000/projects/sample", registryHash: "a".repeat(64),
      archive, local: { sha256: result.sha256, bytes: result.bytes }, operatingBackup: result });
    assert.equal(receipt.operatingBackup.path, result.path);
    assert.throws(() => copyToOperatingBackup(archive, "sample", "20261023-120000", sha256(archive), path.join(temp, "D-backup")), /BACKUP_ALREADY_EXISTS/);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test("rejects traversal and linked runtime files", () => {
  assert.throws(() => validateOperatingSource({ projectId: "sample", release: "20261023-120000",
    directory: "releases/20261023-100000/projects/../sample" }), /BACKUP_SOURCE_INVALID/);
  assert.throws(() => validateOperatingSource({ projectId: "other", release: "20261023-120000",
    directory: "releases/20261023-100000/projects/sample" }), /BACKUP_SOURCE_INVALID/);
  const temp = mkdtempSync(path.join(os.tmpdir(), "forest-backup-link-"));
  try {
    const runtime = path.join(temp, "runtime");
    mkdirSync(path.join(runtime, ".next"), { recursive: true });
    writeFileSync(path.join(runtime, ".next", "BUILD_ID"), "fixture");
    try {
      symlinkSync(path.join(runtime, ".next", "BUILD_ID"), path.join(runtime, "linked"), "file");
      assert.throws(() => createLocalArchive(runtime, path.join(temp, "linked.tgz")), /BACKUP_SPECIAL_ENTRY_REJECTED/);
    } catch (error) { if (error.code !== "EPERM") throw error; }
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test("retention keeps today and six earlier KST dates and requires owned hash proof", () => {
  const now = new Date("2026-10-23T03:00:00Z");
  assert.equal(retentionCutoff(now), "2026-10-17");
  const receipt = { tool: "forest-deploy-file-backup", version: 1, release: "20261016-120000", sha256: "b".repeat(64), bytes: 10 };
  assert.equal(retentionCandidate("2026-10-16", "2026-10-17", receipt, "b".repeat(64), 10), true);
  assert.equal(retentionCandidate("2026-10-17", "2026-10-17", receipt, "b".repeat(64), 10), false);
  assert.equal(retentionCandidate("2026-10-16", "2026-10-17", { ...receipt, tool: "other" }, "b".repeat(64), 10), false);
  assert.equal(retentionCandidate("2026-10-16", "2026-10-17", receipt, "c".repeat(64), 10), false);
});

test("writes only a project-scoped backup status in a temporary fixture", () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "forest-backup-status-"));
  try {
    const file = writeBackupStatus({ projectId: "sample", status: "verified" }, temp);
    assert.equal(path.basename(file), "sample.json");
    assert.throws(() => writeBackupStatus({ projectId: "../other", status: "verified" }, temp), /BACKUP_STATUS_INVALID/);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test("local retention deletes only an old verified archive owned by this tool", () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "forest-backup-retain-"));
  try {
    const old = path.join(temp, "20261016-120000");
    const recent = path.join(temp, "20261017-120000");
    mkdirSync(old); mkdirSync(recent);
    const archive = path.join(old, "sample.tgz");
    writeFileSync(archive, "fixture");
    writeFileSync(path.join(old, "sample.receipt.json"), JSON.stringify({ tool: "forest-deploy-file-backup",
      project: "sample", release: "20261016-120000", sha256: sha256(archive), bytes: 7 }));
    writeFileSync(path.join(old, "other.tgz"), "keep");
    writeFileSync(path.join(recent, "sample.tgz"), "keep");
    const result = pruneLocalBackups("sample", new Date("2026-10-23T03:00:00Z"), temp);
    assert.equal(result.deleted, 1);
    assert.equal(existsSync(archive), false);
    assert.equal(existsSync(path.join(old, "other.tgz")), true);
    assert.equal(existsSync(path.join(recent, "sample.tgz")), true);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test("operating D-volume retention deletes only owned old archives", () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "forest-backup-volume-"));
  try {
    const old = path.join(temp, "sample", "\uC18C\uC2A4", "2026-10-16");
    mkdirSync(old, { recursive: true });
    const archive = path.join(old, "20261016-120000.tgz");
    writeFileSync(archive, "fixture");
    writeFileSync(path.join(old, "20261016-120000.receipt.json"), JSON.stringify({ tool: "forest-deploy-file-backup",
      version: 1, project: "sample", release: "20261016-120000", sha256: sha256(archive), bytes: 7 }));
    writeFileSync(path.join(old, "unmanaged.txt"), "keep");
    writeFileSync(path.join(old, "20261016-130000.receipt.json"), JSON.stringify({ tool: "forest-deploy-file-backup",
      version: 1, project: "sample", release: "../outside", sha256: sha256(archive), bytes: 7 }));
    const result = pruneOperatingBackups("sample", new Date("2026-10-23T03:00:00Z"), temp);
    assert.equal(result.deleted, 1);
    assert.equal(existsSync(archive), false);
    assert.equal(existsSync(path.join(old, "unmanaged.txt")), true);
    assert.equal(existsSync(path.join(old, "20261016-130000.receipt.json")), true);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
