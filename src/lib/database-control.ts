import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { win32 } from "node:path";
import { apiAuthorized } from "./admin-auth";
import { deploymentDatabases } from "./backup-selection";
import { operatingPath } from "./runtime-path";
import { readStatusSnapshot } from "./status-read-repository.ts";

export type DatabaseTarget = "dev" | "prod";
export type DatabaseAction = "start" | "stop" | "restart";
export type DatabaseState = "running" | "stopped" | "processing" | "unknown" | "unavailable";
type Registered = { id: string; profile: string; container: string; projects?: string[] };
export type DatabaseCard = { id: string; name: string; state: DatabaseState; projects: string[];
  actions: Record<DatabaseAction, boolean>; reason?: string };

const CONFIG = operatingPath("ForestDeploy", "config", "database-backup.json");
const CONTROL_CONFIG = operatingPath("ForestDeploy", "config", "database-control.json");
const SYSTEM_ROOT = process.env.SystemRoot ?? "";
const WSL = win32.join(SYSTEM_ROOT, "System32", "wsl.exe");
const EMPTY_ACTIONS = { start: false, stop: false, restart: false };
const JOBS = operatingPath("ForestDeploy", "state", "database-control-jobs");
const WORKER = operatingPath("ForestDeploy", "tools", "database-control-worker.mjs");
const NODE = operatingPath("ForestServer", "runtime", "node-v24.21.0-win-x64", "node.exe");
const SSH = win32.join(win32.parse(SYSTEM_ROOT).root, "Program Files", "OpenSSH", "ssh.exe");
const DEV_NODE = "D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe";
const DEV_TOOL = "D:/ForestDeploy/deployed/database-control-development.mjs";
export type DatabaseControlJob = { id: string; databaseId: string; target: DatabaseTarget; action: DatabaseAction;
  requestSource: "web" | "ai"; status: "queued" | "validating" | "executing" | "checking" | "succeeded" | "failed" | "blocked_configuration";
  progressPercent: number; progressStage: string; createdAt: string; startedAt?: string; finishedAt?: string; reason?: string;
  estimatedDurationSeconds: number | null };

export function parseTarget(value: unknown): DatabaseTarget | null { return value === "dev" || value === "prod" ? value : null; }
export function parseAction(value: unknown): DatabaseAction | null { return value === "start" || value === "stop" || value === "restart" ? value : null; }
export function parseRequest(value: unknown): { target: DatabaseTarget; id: string; action: DatabaseAction } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "action,id,target" || !parseTarget(raw.target) ||
    typeof raw.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(raw.id) || !parseAction(raw.action)) return null;
  return { target: raw.target as DatabaseTarget, id: raw.id, action: raw.action as DatabaseAction };
}

export async function registeredDatabases(configFile = existsSync(CONTROL_CONFIG) ? CONTROL_CONFIG : CONFIG): Promise<Registered[]> {
  const raw: unknown = JSON.parse(await readFile(configFile, "utf8"));
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("DATABASE_CATALOG_UNAVAILABLE");
  const config = raw as Record<string, unknown>;
  if (config.version !== 1 || config.scope !== "production" || config.adapter !== "wsl-docker" || config.distribution !== "ForestLocalOps" ||
    config.expectedImage !== "supabase/postgres:17.6.1.136" || !Array.isArray(config.projects)) throw Error("DATABASE_CATALOG_UNAVAILABLE");
  const rows: Registered[] = [], seen = new Set<string>();
  for (const entry of config.projects) {
    if (!entry || typeof entry !== "object") throw Error("DATABASE_CATALOG_UNAVAILABLE");
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(row.id) || seen.has(row.id) ||
      typeof row.profile !== "string" || !/^[A-Za-z0-9_-]+$/.test(row.profile) ||
      typeof row.container !== "string" || row.container !== `forest-local-production-${row.profile.toLowerCase().replaceAll("_", "-")}-db` ||
      row.projects !== undefined && (!Array.isArray(row.projects) || row.projects.some((id: unknown) => typeof id !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(id)))) throw Error("DATABASE_CATALOG_UNAVAILABLE");
    seen.add(row.id); rows.push({ id: row.id, profile: row.profile, container: row.container,
      ...(Array.isArray(row.projects) ? { projects: row.projects as string[] } : {}) });
  }
  return rows;
}

export function projectsForDatabase(id: string): string[] {
  return Object.entries(deploymentDatabases).filter(([, database]) => database === id).map(([project]) => project);
}

export async function inspectDatabase(row: Registered, run = spawn): Promise<DatabaseState> {
  return new Promise((resolve) => {
    const format = '{{.Name}}|{{.Config.Image}}|{{json .Config.Labels}}|{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{end}}|{{range .Mounts}}{{.Type}}:{{.Name}}:{{.Destination}};{{end}}';
    const child = run(WSL, ["--distribution", "ForestLocalOps", "--user", "root", "--exec", "docker", "inspect", "--format", format, row.container],
      { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    let output = "", finished = false;
    const done = (state: DatabaseState) => { if (finished) return; finished = true; clearTimeout(timer); resolve(state); };
    const timer = setTimeout(() => { child.kill(); done("unknown"); }, 5000);
    child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); if (output.length > 4096) { child.kill(); done("unknown"); } });
    child.on("error", () => done("unknown"));
    child.on("close", (code) => {
      if (code !== 0) return done("unknown");
      const [name, image, labelText, state, health, mounts] = output.trim().split("|");
      const volume = `${row.container.slice(0, -3)}-database-data`;
      let labels: Record<string, string>;
      try { labels = JSON.parse(labelText); } catch { return done("unknown"); }
      if (name !== `/${row.container}` || image !== "supabase/postgres:17.6.1.136" || labels["com.forest.environment"] !== "local-production" ||
        labels["com.forest.project"] !== row.profile || labels["com.docker.compose.service"] !== "db" ||
        !mounts?.split(";").includes(`volume:${volume}:/var/lib/postgresql/data`)) return done("unknown");
      done(state === "running" && health === "healthy" ? "running" : state === "exited" || state === "created" ? "stopped" : "unknown");
    });
  });
}

export async function inspectDevelopment(row: Registered, run = spawn): Promise<DatabaseState> {
  return new Promise((resolve) => {
    const child = run(SSH, ["forest-development-history", DEV_NODE, DEV_TOOL, row.id, "status"],
      { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    let output = "", finished = false;
    const done = (state: DatabaseState) => { if (finished) return; finished = true; clearTimeout(timer); resolve(state); };
    const timer = setTimeout(() => { child.kill(); done("unavailable"); }, 15000);
    child.stdout?.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); if (output.length > 1024) { child.kill(); done("unavailable"); } });
    child.on("error", () => done("unavailable"));
    child.on("close", (code) => {
      if (code !== 0) return done("unavailable");
      try { const parsed = JSON.parse(output.trim()) as { status?: string; state?: string };
        done(parsed.status === "ok" && (parsed.state === "running" || parsed.state === "stopped") ? parsed.state : "unavailable"); }
      catch { done("unavailable"); }
    });
  });
}

export async function listDatabaseCards(target: DatabaseTarget, configFile = existsSync(CONTROL_CONFIG) ? CONTROL_CONFIG : CONFIG, inspect = inspectDatabase): Promise<DatabaseCard[]> {
  const load = () => readDatabaseCards(target, configFile, inspect);
  if (configFile !== (existsSync(CONTROL_CONFIG) ? CONTROL_CONFIG : CONFIG) || inspect !== inspectDatabase) return load();
  return readStatusSnapshot(`databases:${target}`, load, cards => cards.every(card => card.state === "running" || card.state === "stopped"));
}

async function readDatabaseCards(target: DatabaseTarget, configFile: string, inspect: typeof inspectDatabase): Promise<DatabaseCard[]> {
  const rows = await registeredDatabases(configFile);
  if (target === "dev") {
    const available = existsSync(WORKER) && existsSync(NODE);
    return Promise.all(rows.map(async (row): Promise<DatabaseCard> => {
      const state = await inspectDevelopment(row);
      return { id: row.id, name: row.profile, state, projects: row.projects ?? projectsForDatabase(row.id),
        actions: available ? { start: state === "stopped", stop: state === "running", restart: state === "running" } : { ...EMPTY_ACTIONS },
        ...(state === "unavailable" || !available ? { reason: "DEV_CONTROL_ADAPTER_REQUIRED" } : {}) };
    }));
  }
  const available = existsSync(WORKER) && existsSync(NODE);
  return Promise.all(rows.map(async (row): Promise<DatabaseCard> => {
    const state = await inspect(row);
    return { id: row.id, name: row.profile, state, projects: row.projects ?? projectsForDatabase(row.id),
      actions: available ? { start: state === "stopped", stop: state === "running" && row.id !== "vastForest", restart: state === "running" } : { ...EMPTY_ACTIONS },
      ...(available ? row.id === "vastForest" && state === "running" ? { reason: "AUTH_DATABASE_WEB_STOP_BLOCKED" } : {} : { reason: "CONTROL_ADAPTER_REQUIRED" }) };
  }));
}

export function authorizeDatabaseRequest(header: string | null) { return apiAuthorized(header); }

export async function listControlJobs(folder = JOBS): Promise<DatabaseControlJob[]> {
  let names: string[];
  try { names = await readdir(folder); } catch { return []; }
  const jobs = await Promise.all(names.filter((name) => /^[0-9a-f-]{36}\.json$/.test(name)).map(async (name) => {
    try { return JSON.parse(await readFile(path.join(folder, name), "utf8")) as DatabaseControlJob; } catch { return null; }
  }));
  const recent = jobs.filter((job): job is DatabaseControlJob => !!job && typeof job.id === "string" &&
    typeof job.createdAt === "string" && typeof job.databaseId === "string" &&
    (job.target === "dev" || job.target === "prod")).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return recent.slice(0, 50).map((job) => ({ ...job, estimatedDurationSeconds: estimateDuration(job, recent) }));
}

export function estimateDuration(job: DatabaseControlJob, history: DatabaseControlJob[]): number | null {
  const seconds = history.filter((item) => item.id !== job.id && item.status === "succeeded" &&
    item.databaseId === job.databaseId && item.target === job.target && item.action === job.action)
    .slice(0, 5).map((item) => (Date.parse(item.finishedAt ?? "") - Date.parse(item.startedAt ?? "")) / 1000)
    .filter((value) => Number.isFinite(value) && value > 0 && value <= 3600).sort((a, b) => a - b);
  if (seconds.length < 3) return null;
  const middle = Math.floor(seconds.length / 2);
  return Math.round(seconds.length % 2 ? seconds[middle] : (seconds[middle - 1] + seconds[middle]) / 2);
}

export async function requestControl(input: unknown, source: "web" | "ai", options: { configFile?: string; jobsFolder?: string; adapterAvailable?: boolean } = {}) {
  const valid = parseRequest(input);
  if (!valid) return { error: "DATABASE_REQUEST_INVALID", status: 400 } as const;
  const catalog = await registeredDatabases(options.configFile);
  if (!catalog.some((row) => row.id === valid.id)) return { error: "DATABASE_UNKNOWN", status: 404 } as const;
  const folder = options.jobsFolder ?? JOBS;
  if ((await listControlJobs(folder)).some((job) => job.databaseId === valid.id && job.target === valid.target &&
    ["queued", "validating", "executing", "checking"].includes(job.status)))
    return { error: "DATABASE_CONTROL_BUSY", status: 409 } as const;
  const available = options.adapterAvailable ?? (existsSync(WORKER) && existsSync(NODE));
  const now = new Date().toISOString();
  const blocked = !available || valid.id === "vastForest" && valid.target === "prod" && valid.action === "stop" && source === "web";
  const job: DatabaseControlJob = { id: randomUUID(), databaseId: valid.id, target: valid.target, action: valid.action,
    requestSource: source, status: blocked ? "blocked_configuration" : "queued", progressPercent: 0, progressStage: blocked ? "blocked_configuration" : "queued",
    estimatedDurationSeconds: null, createdAt: now, ...(blocked ? { finishedAt: now,
      reason: valid.target === "dev" ? "DEV_CONTROL_ADAPTER_REQUIRED" : !available ? "CONTROL_ADAPTER_REQUIRED" : "AUTH_DATABASE_WEB_STOP_BLOCKED" } : {}) };
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, `${job.id}.json`), JSON.stringify(job), { flag: "wx" });
  if (!blocked && !options.jobsFolder) {
    const child = spawn(NODE, [WORKER, job.id], { windowsHide: true, detached: true, stdio: "ignore" });
    const markUnstarted = async () => {
      try { const file = path.join(folder, `${job.id}.json`);
        const current = JSON.parse(await readFile(file, "utf8")) as DatabaseControlJob;
        if (current.status !== "queued") return;
        await writeFile(file, JSON.stringify({ ...current, status: "failed", finishedAt: new Date().toISOString(), reason: "WORKER_START_FAILED" }));
      } catch { /* Preserve the job file for operator inspection. */ }
    };
    child.on("error", markUnstarted);
    child.on("exit", (code) => { if (code !== 0) void markUnstarted(); });
    child.unref();
  }
  return { job, status: blocked ? 409 : 202 } as const;
}
