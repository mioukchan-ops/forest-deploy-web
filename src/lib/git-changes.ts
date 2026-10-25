import { createHash, timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { operatingPath } from "./runtime-path";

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
    const result = await exec(gitExe, [...trust, "-C", root, ...args], {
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

type GitFile = { path: string; status: string; blocked: boolean };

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
    if (renamed) i++;
    files.push({ path, status, blocked: renamed || blocked.test(path) || status.includes("U") || status[0] !== " " && status[0] !== "?" });
  }
  const diff = files.some(file => file.status !== "??")
    ? await git(root, ["diff", "HEAD", "--binary", "--no-ext-diff"], readOnlyEnv) : "";
  const untracked = files.filter(file => file.status === "??").map(file => file.path);
  const hash = createHash("sha256").update(head).update(porcelain).update(diff);
  for (const path of untracked) {
    const file = resolve(root, path);
    if (!file.toLowerCase().startsWith(resolve(root).toLowerCase() + sep.toLowerCase())) continue;
    const info = await stat(file);
    hash.update(path).update(String(info.size)).update(String(info.mtimeMs));
    if (!blocked.test(path)) hash.update(await readFile(file));
  }
  return { head, snapshot: hash.digest("hex"), files };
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
  const author = (await git(root, ["config", "get", "--default=Forest Deploy", "user.name"], readOnlyEnv)).trim() || "Forest Deploy";
  const email = (await git(root, ["config", "get", "--default=forest-deploy@localhost", "user.email"], readOnlyEnv)).trim() || "forest-deploy@localhost";
  const temp = await mkdtemp(join(tmpdir(), "forest-commit-"));
  const env = { GIT_INDEX_FILE: join(temp, "index") };
  try {
    await git(root, ["read-tree", "HEAD"], env);
    await git(root, ["add", "--", ...(files as string[])], env);
    const staged = (await git(root, ["diff", "--cached", "--name-only", "-z"], env)).split("\0").filter(Boolean);
    if (!staged.length || staged.some((path) => !(files as string[]).includes(path))) throw new GitRequestError("SELECTION_CHANGED", 409);
    const current = await state(root);
    if (current.snapshot !== snapshot) throw new GitRequestError("SNAPSHOT_CHANGED", 409);
    const tree = (await git(root, ["write-tree"], env)).trim();
    const revision = (await git(root, ["commit-tree", tree, "-p", before.head, "-m", message.trim()], {
      ...env, GIT_AUTHOR_NAME: author, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: author, GIT_COMMITTER_EMAIL: email,
    })).trim();
    await git(root, ["update-ref", "HEAD", revision, before.head]);
    // Keep unrelated staged changes intact while matching selected paths to the new HEAD.
    for (const file of files as string[]) {
      const entry = (await git(root, ["ls-files", "--stage", "-z", "--", file], env)).split("\0")[0];
      const match = /^(\d{6}) ([a-f0-9]{40,64}) 0\t/.exec(entry);
      if (match) await git(root, ["update-index", "--add", "--cacheinfo", match[1], match[2], file]);
      else await git(root, ["update-index", "--force-remove", "--", file]);
    }
    return { revision };
  } finally { await rm(temp, { recursive: true, force: true }); }
}
