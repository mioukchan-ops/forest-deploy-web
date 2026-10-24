import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { registerHooks } from "node:module";
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === "./runtime-path" ? "./runtime-path.ts" : specifier, context);
} });
const { commitSelected, getGitChanges, getGitSummary, requireProject, validToken } = await import("../src/lib/git-changes.ts");

const gitExe = process.env.FOREST_GIT_EXE || "C:/ForestServer/runtime/mingit/cmd/git.exe";
const git = (root, ...args) => execFileSync(gitExe, ["-C", root, ...args], { encoding: "utf8" }).trim();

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
  } finally { await rm(root, { recursive: true, force: true }); }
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
    assert.equal(git(root, "diff", "--cached", "--name-only"), "b.txt");
    assert.equal(await readFile(join(root, ".env"), "utf8"), "TOKEN=secret");
    await assert.rejects(commitSelected(root, { snapshot: before.snapshot, files: ["a.txt"], message: "stale" }), { code: "SNAPSHOT_CHANGED" });
  } finally { await rm(root, { recursive: true, force: true }); }
});
