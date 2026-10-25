import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === "./runtime-path" ? "./runtime-path.ts" : specifier, context);
} });
const { commitSelected, getGitChanges, getGitSummary, requireProject, validToken } = await import("../src/lib/git-changes.ts");

const gitExe = process.env.FOREST_GIT_EXE || "C:/ForestServer/runtime/mingit/cmd/git.exe";
const git = (root, ...args) => execFileSync(gitExe, ["-C", root, ...args], { encoding: "utf8" }).trim();

async function removeFixture(root) {
  assert.ok(resolve(root).startsWith(resolve(tmpdir()) + sep) && root.includes("forest-git-"));
  await rm(root, { recursive: true, force: true });
}

test("auth requires the configured bearer token", () => {
  const token = "a".repeat(40);
  assert.equal(validToken(`Bearer ${token}`, token), true);
  assert.equal(validToken("Bearer wrong", token), false);
  assert.equal(validToken("Bearer é", token), false);
  assert.equal(validToken(`Bearer ${token}`, undefined), false);
});

test("overview rejects unknown projects and counts tracked/untracked nonignored changes without filenames", async () => {
  assert.throws(() => requireProject("../escape", [{ id: "sample", source: "C:/sample" }]), { code: "PROJECT_ID_INVALID" });
  assert.throws(() => requireProject("missing", [{ id: "sample", source: "C:/sample" }]), { code: "PROJECT_UNKNOWN" });
  for (const source of ["*", "C:/repos/*", "relative/repo", "C:/repo\0other"])
    assert.throws(() => requireProject("sample", [{ id: "sample", source }]), { code: "PROJECT_SOURCE_INVALID" });
  const root = await mkdtemp(join(tmpdir(), "forest-git-"));
  try {
    git(root, "init", "-q");
    git(root, "config", "user.name", "Test User");
    git(root, "config", "user.email", "test@example.invalid");
    await writeFile(join(root, "tracked.txt"), "first");
    await writeFile(join(root, ".gitignore"), "ignored.txt\n");
    git(root, "add", "--", "tracked.txt", ".gitignore");
    git(root, "commit", "-qm", "initial");
    assert.equal((await getGitSummary(root)).changedFileCount, 0);
    await writeFile(join(root, "tracked.txt"), "changed");
    await writeFile(join(root, "new.txt"), "new");
    await writeFile(join(root, "ignored.txt"), "ignored");
    const summary = await getGitSummary(root);
    assert.match(summary.head, /^[a-f0-9]{40}$/);
    assert.equal(summary.changedFileCount, 2);
    await mkdir(join(root, "nested"));
    await writeFile(join(root, "nested", "one.txt"), "one");
    await writeFile(join(root, "nested", "two.txt"), "two");
    const grouped = await getGitSummary(root);
    assert.equal(grouped.changed, true);
    assert.equal(grouped.changedFileCount, null);
    assert.equal(Object.hasOwn(summary, "files"), false);
  } finally { await removeFixture(root); }
});

test("commits selected files only, preserves existing staged changes, rejects changed snapshot and secrets", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-git-"));
  try {
    git(root, "init", "-q");
    git(root, "config", "user.name", "Test User");
    git(root, "config", "user.email", "test@example.invalid");
    await Promise.all([writeFile(join(root, "a.txt"), "old a"), writeFile(join(root, "b.txt"), "old b")]);
    git(root, "add", "--", "a.txt", "b.txt");
    git(root, "commit", "-qm", "initial");
    await writeFile(join(root, "a.txt"), "new a");
    await writeFile(join(root, "b.txt"), "new b");
    git(root, "add", "--", "b.txt");
    await writeFile(join(root, ".env"), "TOKEN=secret");
    const before = await getGitChanges(root);
    assert.equal(before.files.find((file) => file.path === ".env")?.blocked, true);
    assert.equal(before.files.find((file) => file.path === "b.txt")?.blocked, true);
    await assert.rejects(commitSelected(root, { snapshot: before.snapshot, files: [".env"], message: "bad" }), { code: "FILE_NOT_ALLOWED" });
    const result = await commitSelected(root, { snapshot: before.snapshot, files: ["a.txt"], message: "selected" });
    assert.match(result.revision, /^[a-f0-9]{40}$/);
    assert.equal(git(root, "show", "HEAD:a.txt"), "new a");
    assert.equal(git(root, "show", "HEAD:b.txt"), "old b");
    assert.equal(git(root, "show", "-s", "--format=%an|%ae|%cn|%ce", "HEAD"), "Test User|test@example.invalid|Test User|test@example.invalid");
    assert.equal(git(root, "diff", "--cached", "--name-only"), "b.txt");
    assert.equal(await readFile(join(root, ".env"), "utf8"), "TOKEN=secret");
    await assert.rejects(commitSelected(root, { snapshot: before.snapshot, files: ["a.txt"], message: "stale" }), { code: "SNAPSHOT_CHANGED" });
  } finally { await removeFixture(root); }
});

test("ownership exceptions apply only to the exact project approved by server discovery", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-git-"));
  const other = await mkdtemp(join(tmpdir(), "forest-git-"));
  const original = Object.fromEntries(["GIT_TEST_ASSUME_DIFFERENT_OWNER", "GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM"].map(key => [key, process.env[key]]));
  try {
    for (const folder of [root, other]) {
      git(folder, "init", "-q");
      git(folder, "-c", "user.name=Initial Test", "-c", "user.email=initial@example.invalid", "commit", "--allow-empty", "-qm", "initial");
    }
    const emptyGlobal = join(root, ".git", "test-global-config");
    await writeFile(emptyGlobal, "");
    process.env.GIT_CONFIG_GLOBAL = emptyGlobal;
    process.env.GIT_CONFIG_NOSYSTEM = "1";
    process.env.GIT_TEST_ASSUME_DIFFERENT_OWNER = "1";
    const configBefore = await readFile(join(root, ".git", "config"));
    await assert.rejects(getGitChanges(root), { code: "GIT_COMMAND_FAILED" });
    assert.throws(() => requireProject("outside", [{ id: "approved", source: root }]), { code: "PROJECT_UNKNOWN" });
    const approved = requireProject("approved", [{ id: "approved", source: root }]);
    assert.deepEqual((await getGitChanges(approved)).files, []);
    assert.equal((await getGitSummary(approved)).changed, false);
    await assert.rejects(getGitChanges(other), { code: "GIT_COMMAND_FAILED" });
    assert.deepEqual(await readFile(join(root, ".git", "config")), configBefore);
    assert.equal(await readFile(emptyGlobal, "utf8"), "");
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await removeFixture(root);
    await removeFixture(other);
  }
});

test("missing Git identity uses a command-local deployment identity without changing user config", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-git-"));
  const original = Object.fromEntries(["GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM"].map(key => [key, process.env[key]]));
  try {
    git(root, "init", "-q");
    git(root, "-c", "user.name=Initial Test", "-c", "user.email=initial@example.invalid", "commit", "--allow-empty", "-qm", "initial");
    const emptyGlobal = join(root, ".git", "test-global-config");
    await writeFile(emptyGlobal, "");
    process.env.GIT_CONFIG_GLOBAL = emptyGlobal;
    process.env.GIT_CONFIG_NOSYSTEM = "1";
    const configBefore = await readFile(join(root, ".git", "config"));
    await writeFile(join(root, "selected.txt"), "selected");
    const before = await getGitChanges(root);
    const committed = await commitSelected(root, { snapshot: before.snapshot, files: ["selected.txt"], message: "without user identity" });
    assert.match(committed.revision, /^[a-f0-9]{40}$/);
    assert.equal(git(root, "show", "-s", "--format=%an|%ae|%cn|%ce", "HEAD"), "Forest Deploy|forest-deploy@localhost|Forest Deploy|forest-deploy@localhost");
    assert.deepEqual(await readFile(join(root, ".git", "config")), configBefore);
    assert.equal(await readFile(emptyGlobal, "utf8"), "");
    assert.equal(git(root, "config", "get", "--default=missing", "user.name"), "missing");
    assert.equal(git(root, "config", "get", "--default=missing", "user.email"), "missing");
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    await removeFixture(root);
  }
});

test("clean read-only status and summary preserve the Git index even when tracked timestamps change", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-git-"));
  try {
    git(root, "init", "-q");
    git(root, "config", "user.name", "Test User");
    git(root, "config", "user.email", "test@example.invalid");
    const file = join(root, "tracked.txt");
    await writeFile(file, "unchanged content");
    git(root, "add", "--", "tracked.txt");
    git(root, "commit", "-qm", "initial");
    const originalIndex = await readFile(join(root, ".git", "index"));
    const before = await stat(file);
    await utimes(file, before.atime, new Date(before.mtimeMs - 60_000));
    const changes = await getGitChanges(root);
    assert.deepEqual(changes.files, []);
    assert.match(changes.snapshot, /^[a-f0-9]{64}$/);
    assert.deepEqual(await readFile(join(root, ".git", "index")), originalIndex);
    assert.equal((await getGitSummary(root)).changed, false);
    assert.deepEqual(await readFile(join(root, ".git", "index")), originalIndex);
  } finally { await removeFixture(root); }
});

test("untracked-only snapshots include file contents and selected new-file commits preserve unrelated staging", async () => {
  const root = await mkdtemp(join(tmpdir(), "forest-git-"));
  try {
    git(root, "init", "-q");
    git(root, "config", "user.name", "Test User");
    git(root, "config", "user.email", "test@example.invalid");
    await writeFile(join(root, "staged.txt"), "initial");
    git(root, "add", "--", "staged.txt");
    git(root, "commit", "-qm", "initial");
    await mkdir(join(root, "nested"));
    const file = join(root, "nested", "new file.txt");
    await writeFile(file, "one");
    const original = await stat(file);
    const first = await getGitChanges(root);
    assert.deepEqual(first.files.map(item => item.path), ["nested/new file.txt"]);
    await writeFile(file, "two");
    await utimes(file, original.atime, original.mtime);
    const changed = await getGitChanges(root);
    assert.notEqual(first.snapshot, changed.snapshot);
    await assert.rejects(commitSelected(root, { snapshot: first.snapshot, files: ["nested/new file.txt"], message: "stale" }), { code: "SNAPSHOT_CHANGED" });
    await writeFile(join(root, "staged.txt"), "unrelated staged edit");
    git(root, "add", "--", "staged.txt");
    const indexBefore = await readFile(join(root, ".git", "index"));
    const current = await getGitChanges(root);
    assert.deepEqual(await readFile(join(root, ".git", "index")), indexBefore);
    const result = await commitSelected(root, { snapshot: current.snapshot, files: ["nested/new file.txt"], message: "selected new file" });
    assert.match(result.revision, /^[a-f0-9]{40}$/);
    assert.equal(git(root, "show", "HEAD:nested/new file.txt"), "two");
    assert.equal(git(root, "show", "HEAD:staged.txt"), "initial");
    assert.equal(git(root, "diff", "--cached", "--name-only"), "staged.txt");
    assert.equal((await getGitChanges(root)).files.find(item => item.path === "nested/new file.txt"), undefined);
  } finally { await removeFixture(root); }
});
