import { createHash, timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { copyFile, lstat, mkdtemp, open, readFile, readlink, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { operatingPath } from "./runtime-path.ts";

const exec = promisify(execFile);
// Run the Git binary directly so a timeout also terminates the process doing the work.
const gitExe = process.env.FOREST_GIT_EXE || operatingPath("ForestServer", "runtime", "mingit", "mingw64", "bin", "git.exe");
const readOnlyEnv = { GIT_OPTIONAL_LOCKS: "0" };
const blocked = /(^|\/)(\.env(?:\.[^/]*)?|\.git|\.ssh|\.npmrc|\.netrc|\.pypirc|id_(?:rsa|ed25519|ecdsa)|[^/]*(?:secret|credential|token|private[_-]?key)[^/]*|[^/]*\.(?:pem|key|p12|pfx|p8|jks|keystore))(?=\/|$)/i;
const idPattern = /^[A-Za-z0-9_-]{1,80}$/;
const approvedRoots = new Set<string>();
const rootKey = (root: string) => resolve(root).replaceAll("\\", "/").toLowerCase();

export class GitRequestError extends Error {
  code: string;
  status: number;
  constructor(code: string, status = 400) { super(code); this.code = code; this.status = status; }
}

export function validToken(header: string | null, secret = process.env.FOREST_DEPLOY_RUN_TOKEN): boolean {
  if (!secret || Buffer.byteLength(secret) < 32 || !header?.startsWith("Bearer ")) return false;
  const actual = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function git(root: string, args: string[], env?: Partial<NodeJS.ProcessEnv>, timeout = 30_000): Promise<string> {
  try {
    const trust = approvedRoots.has(rootKey(root)) ? ["-c", `safe.directory=${resolve(root).replaceAll("\\", "/")}`] : [];
    const result = await exec(gitExe, [...trust, "--literal-pathspecs", "-C", root, ...args], {
      env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
      windowsHide: true, timeout,
    });
    return result.stdout;
  } catch { throw new GitRequestError("GIT_COMMAND_FAILED", 409); }
}

export function requireProject(projectId: unknown, projects: { id: string; source: string }[]): string {
  if (typeof projectId !== "string" || !idPattern.test(projectId)) throw new GitRequestError("PROJECT_ID_INVALID");
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new GitRequestError("PROJECT_UNKNOWN", 404);
  if (!isAbsolute(project.source) || /[\0*]/.test(project.source)) throw new GitRequestError("PROJECT_SOURCE_INVALID", 409);
  // Only server-discovered projects may receive an exact, command-local ownership exception.
  approvedRoots.add(rootKey(project.source));
  return project.source;
}

async function verifiedRoot(root: string, timeout = 30_000): Promise<string> {
  const [top, head] = (await git(root, ["rev-parse", "--show-toplevel", "HEAD"], readOnlyEnv, timeout)).trim().split(/\r?\n/);
  if (resolve(top).toLowerCase() !== resolve(root).toLowerCase()) throw new GitRequestError("PROJECT_NOT_GIT_ROOT", 409);
  if (!/^[a-f0-9]{40,64}$/i.test(head ?? "")) throw new GitRequestError("GIT_COMMAND_FAILED", 409);
  return head;
}

type GitFile = { path: string; status: string; blocked: boolean; originalPath?: string };

async function state(root: string) {
  const head = await verifiedRoot(root);
  const porcelain = await git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all"], readOnlyEnv);
  const parts = porcelain.split("\0");
  const files: GitFile[] = [];
  for (let i = 0; i < parts.length - 1; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    const status = entry.slice(0, 2);
    const path = entry.slice(3).replaceAll("\\", "/");
    // Rename/copy entries carry an additional original path. Do not commit them through this form.
    const renamed = status.includes("R") || status.includes("C");
    const originalPath = renamed ? parts[++i]?.replaceAll("\\", "/") : undefined;
    files.push({ path, status, blocked: renamed || blocked.test(path) || status.includes("U") || status[0] !== " " && status[0] !== "?", ...(originalPath ? { originalPath } : {}) });
  }
  const diff = files.some(file => file.status !== "??")
    ? await git(root, ["diff", "HEAD", "--binary", "--no-ext-diff"], readOnlyEnv) : "";
  const untracked = files.filter(file => file.status === "??").map(file => file.path);
  const stagedDiff = files.some(file => file.status !== "??")
    ? await git(root, ["diff", "--cached", "--binary", "--no-ext-diff"], readOnlyEnv) : "";
  const headRef = (await git(root, ["rev-parse", "--symbolic-full-name", "HEAD"], readOnlyEnv)).trim();
  const hash = createHash("sha256").update(head).update(headRef).update(porcelain).update(diff).update(stagedDiff);
  for (const path of untracked) {
    const file = resolve(root, path);
    if (!file.toLowerCase().startsWith(resolve(root).toLowerCase() + sep.toLowerCase())) continue;
    if (!blocked.test(path)) await verifyCommitPaths(root, [path]);
    const info = await lstat(file);
    hash.update(path).update(String(info.size)).update(String(info.mtimeMs));
    if (!blocked.test(path)) hash.update(info.isSymbolicLink() ? await readlink(file) : info.isDirectory() ? "directory" : await readFile(file));
  }
  return { head, headRef, snapshot: hash.digest("hex"), files };
}

export async function getGitChanges(root: string) { return state(root); }

/** Lightweight read-only overview. Git ignores are respected; file contents are never read. */
export async function getGitSummary(root: string) {
  const head = await verifiedRoot(root, 3_000);
  const porcelain = await git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=normal"], readOnlyEnv, 3_000);
  const parts = porcelain.split("\0");
  let changedFileCount = 0;
  let groupedUntracked = false;
  for (let i = 0; i < parts.length - 1; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    changedFileCount++;
    if (entry.startsWith("?? ") && entry.endsWith("/")) groupedUntracked = true;
    if (entry.slice(0, 2).includes("R") || entry.slice(0, 2).includes("C")) i++;
  }
  return { head, changedFileCount: groupedUntracked ? null : changedFileCount, changed: changedFileCount > 0 };
}

export async function commitSelected(root: string, input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new GitRequestError("INPUT_INVALID");
  const { snapshot, files, message } = input as Record<string, unknown>;
  if (typeof snapshot !== "string" || !/^[a-f0-9]{64}$/.test(snapshot) ||
    !Array.isArray(files) || files.length === 0 || files.length > 100 ||
    !files.every((file) => typeof file === "string") || new Set(files).size !== files.length ||
    typeof message !== "string" || !message.trim() || message.length > 200 || /[\r\n\0]/.test(message))
    throw new GitRequestError("INPUT_INVALID");
  const before = await state(root);
  if (before.snapshot !== snapshot) throw new GitRequestError("SNAPSHOT_CHANGED", 409);
  for (const file of files as string[]) {
    if (!before.files.some((item) => item.path === file && !item.blocked) || blocked.test(file) ||
      file.startsWith("-") || file.includes("\0") || relative(root, resolve(root, file)).startsWith(".."))
      throw new GitRequestError("FILE_NOT_ALLOWED", 400);
  }
  const result = await commitFiles(root, before, files as string[], message.trim());
  return { revision: result.revision };
}

/** Commit the selected development project's current source, without including secret paths. */
export async function commitDevelopmentChanges(root: string, message: string) {
  if (!approvedRoots.has(rootKey(root))) throw new GitRequestError("PROJECT_SOURCE_NOT_APPROVED", 409);
  if (typeof message !== "string" || !message.trim() || message.length > 200 || /[\r\n\0]/.test(message))
    throw new GitRequestError("INPUT_INVALID");
  const before = await state(root);
  const files = new Set<string>();
  let excludedFileCount = 0;
  for (const file of before.files) {
    if (file.status.includes("U") || file.status === "AA" || file.status === "DD")
      throw new GitRequestError("GIT_CONFLICT", 409);
    if (file.originalPath && blocked.test(file.originalPath) !== blocked.test(file.path))
      throw new GitRequestError("GIT_UNSAFE_RENAME", 409);
    if (blocked.test(file.path)) { excludedFileCount++; continue; }
    files.add(file.path);
    if (file.originalPath) files.add(file.originalPath);
  }
  if (!files.size) return { revision: before.head, committedFileCount: 0, excludedFileCount };
  const result = await commitFiles(root, before, [...files], message.trim(), true);
  return { ...result, excludedFileCount };
}

async function verifyCommitPaths(root: string, files: string[]) {
  for (const file of files) {
    const local = relative(root, resolve(root, file));
    if (!local || local.startsWith("..") || isAbsolute(local) || file.includes("\0") || blocked.test(file))
      throw new GitRequestError("FILE_NOT_ALLOWED", 400);
    // Check parents too: Windows junctions and directory symlinks must never escape the project.
    let current = root;
    for (const part of local.split(sep)) {
      current = join(current, part);
      try {
        const info = await lstat(current);
        if (info.isSymbolicLink() || current === resolve(root, file) && info.isDirectory())
          throw new GitRequestError("GIT_UNSUPPORTED_FILE", 409);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        break; // Deleted tracked paths are valid commit inputs.
      }
    }
  }
}

async function commitFiles(root: string, before: Awaited<ReturnType<typeof state>>, files: string[], message: string, allowUnchanged = false) {
  const author = (await git(root, ["config", "get", "--default=Forest Deploy", "user.name"], readOnlyEnv)).trim() || "Forest Deploy";
  const email = (await git(root, ["config", "get", "--default=forest-deploy@localhost", "user.email"], readOnlyEnv)).trim() || "forest-deploy@localhost";
  const temp = await mkdtemp(join(tmpdir(), "forest-commit-"));
  const env = { GIT_INDEX_FILE: join(temp, "index") };
  const indexPath = resolve(root, (await git(root, ["rev-parse", "--git-path", "index"], readOnlyEnv)).trim());
  const lockPath = `${indexPath}.lock`;
  let ownsLock = false;
  try {
    try {
      const lock = await open(lockPath, "wx");
      ownsLock = true;
      await lock.close();
    } catch { throw new GitRequestError("GIT_INDEX_BUSY", 409); }
    if ((await state(root)).snapshot !== before.snapshot) throw new GitRequestError("SNAPSHOT_CHANGED", 409);
    await verifyCommitPaths(root, files);
    await git(root, ["read-tree", "HEAD"], env);
    // Explicit path batches stay below Windows' command-line limit for large projects.
    const batches: string[][] = [];
    let batch: string[] = [];
    for (const file of files) {
      if (batch.join(" ").length + file.length > 8_000 && batch.length) {
        await git(root, ["add", "--", ...batch], env);
        batches.push(batch);
        batch = [];
      }
      batch.push(file);
    }
    if (batch.length) { await git(root, ["add", "--", ...batch], env); batches.push(batch); }
    const staged = (await git(root, ["diff", "--cached", "--no-renames", "--name-only", "-z"], env)).split("\0").filter(Boolean);
    if (!staged.length && allowUnchanged) {
      if ((await state(root)).snapshot !== before.snapshot) throw new GitRequestError("SNAPSHOT_CHANGED", 409);
      return { revision: before.head, committedFileCount: 0 };
    }
    if (!staged.length || staged.some((path) => !files.includes(path))) throw new GitRequestError("SELECTION_CHANGED", 409);
    const entries = (await git(root, ["ls-files", "--stage", "-z"], env)).split("\0").filter(Boolean);
    for (const entry of entries) {
      const match = /^(\d{6}) ([a-f0-9]{40,64}) 0\t([\s\S]+)$/.exec(entry);
      if (match && files.includes(match[3])) {
        if (match[1] !== "100644" && match[1] !== "100755") throw new GitRequestError("GIT_UNSUPPORTED_FILE", 409);
      }
    }
    // Prepare the updated real index separately, preserving excluded/unrelated staging byte-for-byte.
    const publishEnv = { GIT_INDEX_FILE: join(temp, "publish-index") };
    try { await copyFile(indexPath, publishEnv.GIT_INDEX_FILE); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      await git(root, ["read-tree", "HEAD"], publishEnv);
    }
    const tree = (await git(root, ["write-tree"], env)).trim();
    for (const paths of batches) await git(root, ["reset", "-q", tree, "--", ...paths], publishEnv);
    const revision = (await git(root, ["commit-tree", tree, "-p", before.head, "-m", message], {
      ...env, GIT_AUTHOR_NAME: author, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: author, GIT_COMMITTER_EMAIL: email,
    })).trim();
    await writeFile(lockPath, await readFile(publishEnv.GIT_INDEX_FILE));
    if ((await state(root)).snapshot !== before.snapshot) throw new GitRequestError("SNAPSHOT_CHANGED", 409);
    await verifyCommitPaths(root, files);
    await git(root, ["update-ref", before.headRef, revision, before.head]);
    try { await rename(lockPath, indexPath); ownsLock = false; }
    catch (error) {
      await git(root, ["update-ref", before.headRef, before.head, revision]);
      throw error;
    }
    return { revision, committedFileCount: files.length };
  } finally {
    if (ownsLock) await rm(lockPath, { force: true });
    await rm(temp, { recursive: true, force: true });
  }
}
