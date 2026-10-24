import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { apiAuthorized } from "./admin-auth";
import { operatingPath } from "./runtime-path";

export type ServerTarget = "dev" | "prod";
export type ServerAction = "start" | "stop" | "restart";
export type ServerState = "running" | "stopped" | "processing" | "unknown" | "unavailable";
type Registered = { id: string; name: string; port: number; task: string; directory: string; healthPath: string };
export type ServerCard = { id: string; name: string; state: ServerState; projects: string[];
  actions: Record<ServerAction, boolean>; reason?: string };
export type ServerJob = { id: string; serverId: string; target: ServerTarget; action: ServerAction; requestSource: "web" | "ai";
  status: "queued" | "validating" | "executing" | "checking" | "succeeded" | "failed" | "blocked_configuration";
  progressPercent: number; progressStage: string; estimatedDurationSeconds: number | null;
  createdAt: string; startedAt?: string; finishedAt?: string; reason?: string };

const catalog = operatingPath("ForestServer", "config", "projects.json");
const jobsRoot = operatingPath("ForestDeploy", "state", "server-control-jobs");
const snapshotFile = operatingPath("ForestDeploy", "state", "server-control-status.json");
const worker = operatingPath("ForestDeploy", "tools", "server-control-worker.mjs");
const node = operatingPath("ForestServer", "runtime", "node-v24.21.0-win-x64", "node.exe");
const expected: Record<string, { port: number; task: string }> = {
  vastForest: { port: 3500, task: "Forest-Vast" },
  "vastForest-erp": { port: 3600, task: "Forest-vastForest-erp" },
  "dongMng-web": { port: 3620, task: "Forest-dongMng-web" },
  "edu-ai-admin-web": { port: 3100, task: "Forest-EduAdmin" },
  "edu-ai-student-web": { port: 3200, task: "Forest-EduStudent" },
  "edu-ai-academy-web": { port: 3300, task: "Forest-EduAcademy" },
  "edu-ai-parent-web": { port: 3400, task: "Forest-EduParent" },
  "forest-deploy-web": { port: 4630, task: "Forest-forest-deploy-web" },
};
const devPorts: Record<string, number> = { vastForest: 4700, "vastForest-erp": 4710, "dongMng-web": 4720,
  "edu-ai-admin-web": 4730, "edu-ai-student-web": 4731, "edu-ai-academy-web": 4732, "edu-ai-parent-web": 4733 };
const unavailableActions = { start: false, stop: false, restart: false };

export function parseTarget(value: unknown): ServerTarget | null { return value === "dev" || value === "prod" ? value : null; }
export function parseAction(value: unknown): ServerAction | null { return value === "start" || value === "stop" || value === "restart" ? value : null; }
export function parseRequest(value: unknown): { target: ServerTarget; id: string; action: ServerAction } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "action,id,target" || !parseTarget(raw.target) ||
    typeof raw.id !== "string" || !Object.hasOwn(expected, raw.id) || !parseAction(raw.action)) return null;
  return { target: raw.target as ServerTarget, id: raw.id, action: raw.action as ServerAction };
}
export function authorizeServerRequest(header: string | null) { return apiAuthorized(header); }

export async function registeredServers(target: ServerTarget, configFile = catalog): Promise<Registered[]> {
  const raw: unknown = JSON.parse((await readFile(configFile, "utf8")).replace(/^\uFEFF/, ""));
  if (!Array.isArray(raw)) throw Error("SERVER_CATALOG_UNAVAILABLE");
  const rows = raw.map((item) => item as Record<string, unknown>);
  const seen = new Set<string>();
  const result: Registered[] = [];
  for (const row of rows) {
    const id = row.id;
    if (typeof id !== "string" || !Object.hasOwn(expected, id) || seen.has(id) || row.port !== expected[id].port || row.task !== expected[id].task ||
      row.runtimeMode !== "standalone" || typeof row.directory !== "string" || !/^releases\/[0-9]{8}-[0-9]{6}\/projects\/[A-Za-z0-9/_-]+$/.test(row.directory) ||
      typeof row.healthPath !== "undefined" && (typeof row.healthPath !== "string" || !/^\/[A-Za-z0-9/_-]*$/.test(row.healthPath))) throw Error("SERVER_CATALOG_UNAVAILABLE");
    seen.add(id);
    if (target === "prod" || devPorts[id]) result.push({ id, name: id, port: target === "prod" ? expected[id].port : devPorts[id],
      task: target === "prod" ? expected[id].task : `Forest-DevRuntime-${id}`, directory: row.directory,
      healthPath: target === "prod" ? typeof row.healthPath === "string" ? row.healthPath : "/" : "/login" });
  }
  return result;
}

export async function readServerSnapshot(file = snapshotFile): Promise<{ checkedAt: string; servers: { target: ServerTarget; id: string; state: ServerState; reason?: string }[] } | null> {
  try {
    const value = JSON.parse(await readFile(file, "utf8")) as { version?: number; checkedAt?: string; servers?: { target: ServerTarget; id: string; state: ServerState; reason?: string }[] };
    const age = Date.now() - Date.parse(value.checkedAt ?? "");
    if (value.version !== 1 || !Number.isFinite(age) || age < -5000 || age > 45000 || !Array.isArray(value.servers)) return null;
    return { checkedAt: value.checkedAt!, servers: value.servers };
  } catch { return null; }
}
// At most 15 registered environment/server keys; never let an older worker snapshot erase a failed manual check.
const connectionMismatches = new Map<string, { checkedAt: string; reason: string }>();
export async function probeServerResponse(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(2500) });
    await response.body?.cancel();
    return response.status > 0 && response.status < 500;
  } catch { return false; }
}
export async function listServerCards(target: ServerTarget, configFile = catalog, snapshotPath = snapshotFile, probe?: typeof probeServerResponse): Promise<ServerCard[]> {
  const rows = await registeredServers(target, configFile);
  const snapshot = await readServerSnapshot(snapshotPath);
  const available = Boolean(snapshot) && existsSync(worker) && existsSync(node);
  return Promise.all(rows.map(async (row): Promise<ServerCard> => {
    const recorded = snapshot?.servers.find(item => item.target === target && item.id === row.id);
    let state = recorded && ["running", "stopped", "unknown", "unavailable"].includes(recorded.state) ? recorded.state : "unavailable";
    let reason = recorded?.reason;
    const key = `${target}:${row.id}`;
    const mismatch = connectionMismatches.get(key);
    if (mismatch && mismatch.checkedAt !== snapshot?.checkedAt) connectionMismatches.delete(key);
    if (probe && (state === "running" || state === "stopped")) {
      const reachable = await probe(`http://${target === "prod" ? "127.0.0.1" : "192.168.0.2"}:${row.port}${row.healthPath}`).catch(() => false);
      if (reachable !== (state === "running")) {
        reason = reachable ? "SERVER_STATE_CONFLICT" : "SERVER_HEALTH_FAILED";
        state = "unknown";
        connectionMismatches.set(key, { checkedAt: snapshot!.checkedAt, reason });
      } else connectionMismatches.delete(key);
    } else if (mismatch && mismatch.checkedAt === snapshot?.checkedAt) {
      state = "unknown"; reason = mismatch.reason;
    }
    const stopAllowed = !(target === "prod" && ["forest-deploy-web", "vastForest"].includes(row.id));
    return { id: row.id, name: row.name, state, projects: [row.id],
      actions: available ? { start: state === "stopped", stop: state === "running" && stopAllowed, restart: state === "running" } : { ...unavailableActions },
      ...(state === "unknown" ? { reason: reason ?? "SERVER_TASK_OR_HEALTH_UNAVAILABLE" } : state === "unavailable" ? { reason: reason ?? (snapshot ? "SERVER_STATUS_UNAVAILABLE" : "SERVER_STATUS_STALE") } :
        available ? !stopAllowed ? { reason: row.id === "forest-deploy-web" ? "CONTROL_SITE_STOP_BLOCKED" : "AUTH_WEB_STOP_BLOCKED" } : {} : { reason: "SERVER_CONTROL_ADAPTER_REQUIRED" }) };
  }));
}
export async function listServerJobs(folder = jobsRoot): Promise<ServerJob[]> {
  let names: string[]; try { names = await readdir(folder); } catch { return []; }
  const jobs = await Promise.all(names.filter(name => /^[0-9a-f-]{36}\.json$/.test(name)).map(async name => {
    try { return JSON.parse(await readFile(path.join(folder, name), "utf8")) as ServerJob; } catch { return null; }
  }));
  const recent = jobs.filter((job): job is ServerJob => Boolean(job)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return recent.slice(0, 50).map(job => ({ ...job, estimatedDurationSeconds: estimateDuration(job, recent) }));
}
export function estimateDuration(job: ServerJob, history: ServerJob[]): number | null {
  const seconds = history.filter(item => item.id !== job.id && item.status === "succeeded" && item.serverId === job.serverId &&
    item.target === job.target && item.action === job.action && Date.parse(item.finishedAt ?? "") <= Date.parse(job.createdAt))
    .map(item => (Date.parse(item.finishedAt ?? "") - Date.parse(item.startedAt ?? "")) / 1000)
    .filter(value => Number.isFinite(value) && value > 0 && value <= 3600).slice(0, 5).sort((a, b) => a - b);
  if (seconds.length < 3) return null;
  const middle = Math.floor(seconds.length / 2);
  return Math.round(seconds.length % 2 ? seconds[middle] : (seconds[middle - 1] + seconds[middle]) / 2);
}
export async function requestServerControl(input: unknown, source: "web" | "ai", options: { configFile?: string; jobsFolder?: string } = {}) {
  const valid = parseRequest(input);
  if (!valid) return { error: "SERVER_REQUEST_INVALID", status: 400 } as const;
  const rows = await registeredServers(valid.target, options.configFile);
  if (!rows.some(row => row.id === valid.id)) return { error: "SERVER_UNKNOWN", status: 404 } as const;
  if (valid.target === "prod" && valid.action === "stop" && ["forest-deploy-web", "vastForest"].includes(valid.id))
    return { error: valid.id === "forest-deploy-web" ? "CONTROL_SITE_STOP_BLOCKED" : "AUTH_WEB_STOP_BLOCKED", status: 409 } as const;
  const snapshot = await readServerSnapshot();
  const state = snapshot?.servers.find(item => item.target === valid.target && item.id === valid.id)?.state;
  if (!options.jobsFolder && !snapshot) return { error: "SERVER_STATUS_STALE", status: 409 } as const;
  if (!options.jobsFolder && (valid.action === "start" ? state !== "stopped" : state !== "running"))
    return { error: "SERVER_STATE_CONFLICT", status: 409 } as const;
  const available = existsSync(worker) && existsSync(node);
  const now = new Date().toISOString();
  const job: ServerJob = { id: randomUUID(), serverId: valid.id, target: valid.target, action: valid.action, requestSource: source,
    status: available ? "queued" : "blocked_configuration", progressPercent: 0, progressStage: available ? "queued" : "blocked_configuration",
    estimatedDurationSeconds: null, createdAt: now, ...(!available ? { finishedAt: now, reason: "SERVER_CONTROL_ADAPTER_REQUIRED" } : {}) };
  const folder = options.jobsFolder ?? jobsRoot;
  await mkdir(folder, { recursive: true });
  const marker = path.join(folder, `${valid.target}-${valid.id}.request`);
  if (available && !options.jobsFolder) {
    try { await writeFile(marker, job.id, { flag: "wx" }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === "EEXIST") return { error: "SERVER_REQUEST_ALREADY_QUEUED", status: 409 } as const; throw error; }
  }
  try { await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify(job), { flag: "wx" }); }
  catch (error) { if (available && !options.jobsFolder) await unlink(marker).catch(() => {}); throw error; }
  return { job, status: available ? 202 : 409 } as const;
}
