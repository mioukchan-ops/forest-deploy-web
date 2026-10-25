import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname } from "node:path";
import { operatingPath } from "./runtime-path.ts";

export type BackupSchedule = { enabled: boolean; frequency: "daily" | "weekly" | "monthly"; time: string; weekday: number; dayOfMonth: number };
export type ScheduleRecord = { schedule: BackupSchedule; revision: string; updatedAt: string | null; nextRunAt: string | null };
export const defaultSchedule: BackupSchedule = { enabled: true, frequency: "daily", time: "03:00", weekday: 0, dayOfMonth: 1 };
const defaultFile = process.env.FOREST_BACKUP_SCHEDULE_FILE || operatingPath("ForestDeploy", "config", "database-backup-schedule.json");
const defaultStateFile = process.env.FOREST_BACKUP_SCHEDULE_STATE || operatingPath("ForestDeploy", "state", "database-backups", "schedule-run.json");
export type ScheduleRunSummary = { state: "waiting" | "running" | "success" | "failed"; scheduledAt: string; startedAt: string; finishedAt: string | null; failureCode: string | null;
  scheduleRevision?: string; projects?: { projectId: string; state: "waiting" | "success" | "failed"; failureCode: string | null }[] };

export class ScheduleError extends Error {
  readonly status: 400 | 409 | 503;
  constructor(message: string, status: 400 | 409 | 503) { super(message); this.status = status; }
}

export function acquireScheduleLock(file: string): { release: () => void; recovered: boolean } {
  mkdirSync(dirname(file), { recursive: true });
  let recovered = false;
  let fd: number;
  try { fd = openSync(file, "wx"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw new ScheduleError("SCHEDULE_UNAVAILABLE", 503);
    let raw: string;
    try { raw = readFileSync(file, "utf8"); }
    catch { throw new ScheduleError("SCHEDULE_CONFLICT", 409); }
    let owner: { pid?: unknown; startedAt?: unknown; nonce?: unknown };
    try { owner = JSON.parse(raw); }
    catch { throw new ScheduleError("SCHEDULE_CONFLICT", 409); }
    if (!Number.isSafeInteger(owner.pid) || (owner.pid as number) < 1 || typeof owner.startedAt !== "string" ||
      !Number.isFinite(Date.parse(owner.startedAt)) || typeof owner.nonce !== "string") throw new ScheduleError("SCHEDULE_CONFLICT", 409);
    try { process.kill(owner.pid as number, 0); throw new ScheduleError("SCHEDULE_CONFLICT", 409); }
    catch (failure) { if ((failure as NodeJS.ErrnoException).code !== "ESRCH") throw new ScheduleError("SCHEDULE_CONFLICT", 409); }
    if (readFileSync(file, "utf8") !== raw) throw new ScheduleError("SCHEDULE_CONFLICT", 409);
    try { rmSync(file); fd = openSync(file, "wx"); recovered = true; }
    catch { throw new ScheduleError("SCHEDULE_CONFLICT", 409); }
  }
  const owned = JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString(), nonce: randomUUID() });
  try { writeFileSync(fd, owned); }
  catch { closeSync(fd); rmSync(file); throw new ScheduleError("SCHEDULE_UNAVAILABLE", 503); }
  closeSync(fd);
  return { recovered, release: () => {
    try { if (readFileSync(file, "utf8") === owned) rmSync(file); }
    catch { /* A missing or replaced lock must never be removed. */ }
  } };
}

export function parseSchedule(value: unknown): BackupSchedule | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (Object.keys(item).length !== 5 || typeof item.enabled !== "boolean" ||
    typeof item.frequency !== "string" || !["daily", "weekly", "monthly"].includes(item.frequency) ||
    typeof item.time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time) ||
    !Number.isInteger(item.weekday) || (item.weekday as number) < 0 || (item.weekday as number) > 6 ||
    !Number.isInteger(item.dayOfMonth) || (item.dayOfMonth as number) < 1 || (item.dayOfMonth as number) > 31) return null;
  return item as BackupSchedule;
}

function kstDate(time: Date): { year: number; month: number; day: number } {
  const wall = new Date(time.getTime() + 9 * 3600_000);
  return { year: wall.getUTCFullYear(), month: wall.getUTCMonth(), day: wall.getUTCDate() };
}
function occurrence(schedule: BackupSchedule, year: number, month: number, day: number): Date | null {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  if (schedule.frequency === "weekly" && new Date(Date.UTC(year, month, day)).getUTCDay() !== schedule.weekday) return null;
  if (schedule.frequency === "monthly" && day !== Math.min(schedule.dayOfMonth, last)) return null;
  const [hour, minute] = schedule.time.split(":").map(Number);
  return new Date(Date.UTC(year, month, day, hour - 9, minute));
}
export function scheduledToday(schedule: BackupSchedule, now = new Date()): Date | null {
  const day = kstDate(now);
  return occurrence(schedule, day.year, day.month, day.day);
}
export function nextSchedule(schedule: BackupSchedule, after = new Date()): string | null {
  if (!schedule.enabled) return null;
  const wall = new Date(after.getTime() + 9 * 3600_000);
  for (let offset = 0; offset <= 32; offset++) {
    const day = new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + offset));
    const candidate = occurrence(schedule, day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
    if (candidate && candidate.getTime() > after.getTime()) return candidate.toISOString();
  }
  throw new ScheduleError("SCHEDULE_INVALID", 400);
}
export function dueSchedule(schedule: BackupSchedule, updatedAt: string | null, lastScheduledAt: string | null, now = new Date()): string | null {
  if (!schedule.enabled || !updatedAt) return null;
  const candidate = scheduledToday(schedule, now);
  if (!candidate || candidate.getTime() > now.getTime() || candidate.getTime() <= Date.parse(updatedAt) ||
    (lastScheduledAt && candidate.getTime() <= Date.parse(lastScheduledAt))) return null;
  return candidate.toISOString();
}

export function readScheduleRun({ file = defaultStateFile }: { file?: string } = {}): ScheduleRunSummary | null {
  if (!existsSync(file)) return null;
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    if (raw.version !== 1 || !["waiting", "running", "success", "failed"].includes(raw.state) ||
      typeof raw.scheduledAt !== "string" || !Number.isFinite(Date.parse(raw.scheduledAt)) ||
      typeof raw.startedAt !== "string" || !Number.isFinite(Date.parse(raw.startedAt)) ||
      (raw.finishedAt !== null && (typeof raw.finishedAt !== "string" || !Number.isFinite(Date.parse(raw.finishedAt)))) ||
      (raw.failureCode !== null && (typeof raw.failureCode !== "string" || !/^[A-Z_]+$/.test(raw.failureCode)))) throw Error();
    if (raw.projects !== undefined && (!Array.isArray(raw.projects) || raw.projects.some((item: Record<string, unknown>) => !item ||
      typeof item.projectId !== "string" || !/^[A-Za-z0-9_-]+$/.test(item.projectId) || !["waiting", "success", "failed"].includes(String(item.state)) ||
      item.failureCode !== null && (typeof item.failureCode !== "string" || !/^[A-Z_]+$/.test(item.failureCode))))) throw Error();
    return { state: raw.state, scheduledAt: raw.scheduledAt, startedAt: raw.startedAt,
      finishedAt: raw.finishedAt, failureCode: raw.failureCode,
      ...(typeof raw.scheduleRevision === "string" ? { scheduleRevision: raw.scheduleRevision } : {}),
      ...(Array.isArray(raw.projects) ? { projects: raw.projects } : {}) };
  } catch { throw new ScheduleError("SCHEDULE_UNAVAILABLE", 503); }
}

export function readSchedule({ file = defaultFile, now = new Date() }: { file?: string; now?: Date } = {}): ScheduleRecord {
  if (!existsSync(file)) return { schedule: defaultSchedule, revision: "initial", updatedAt: null, nextRunAt: nextSchedule(defaultSchedule, now) };
  try {
    const raw = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    const schedule = parseSchedule(raw.schedule);
    if (!schedule || typeof raw.revision !== "string" || !/^[0-9a-f-]{36}$/.test(raw.revision) ||
      typeof raw.updatedAt !== "string" || !Number.isFinite(Date.parse(raw.updatedAt))) throw Error();
    return { schedule, revision: raw.revision, updatedAt: raw.updatedAt, nextRunAt: nextSchedule(schedule, now) };
  } catch { throw new ScheduleError("SCHEDULE_UNAVAILABLE", 503); }
}
export function saveSchedule(input: unknown, expectedRevision: unknown, { file = defaultFile, now = new Date() }: { file?: string; now?: Date } = {}): ScheduleRecord {
  const schedule = parseSchedule(input);
  if (!schedule) throw new ScheduleError("SCHEDULE_INVALID", 400);
  if (typeof expectedRevision !== "string" || !/^(?:initial|[0-9a-f-]{36})$/.test(expectedRevision)) throw new ScheduleError("SCHEDULE_INVALID", 400);
  mkdirSync(dirname(file), { recursive: true });
  const lock = acquireScheduleLock(`${file}.lock`);
  try {
    if (readSchedule({ file, now }).revision !== expectedRevision) throw new ScheduleError("SCHEDULE_CONFLICT", 409);
    const record = { schedule, revision: randomUUID(), updatedAt: now.toISOString() };
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    try { writeFileSync(temporary, JSON.stringify(record), { flag: "wx" }); renameSync(temporary, file); }
    finally { if (existsSync(temporary)) rmSync(temporary); }
    return { ...record, nextRunAt: nextSchedule(schedule, now) };
  } finally { lock.release(); }
}
