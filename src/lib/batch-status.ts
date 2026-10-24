import { readFile } from "node:fs/promises";
import { dirname, join, resolve, relative, basename, isAbsolute, sep } from "node:path";
import { operatingPath } from "./runtime-path";

const runRoot = operatingPath("ForestServer", "workers", "edu-ai-pdf-r31", "source", "artifacts", "high_quality_2020_2027_expansion");
const activeRunFile = join(runRoot, "pdf_subject_hourly_20261017_operating_resume_r46", "active_run.json");
const autostartStatusFile = operatingPath("ForestDeploy", "state", "pdf-autostart-status.json");
const staleAfterMs = 30 * 60 * 1000;
const runName = /^pdf_operating_resume_(\d{8})_r(\d+)$/;
type RawStatus = Record<string, unknown>;

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function isAlive(pid: unknown): boolean | null {
  if (typeof pid !== "number" || !Number.isSafeInteger(pid) || pid < 1) return null;
  try { process.kill(pid, 0); return true; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM" ? null : false; }
}
async function latestStatusFile(): Promise<string> {
  if (process.env.BATCH_STATUS_FILE) return process.env.BATCH_STATUS_FILE;
  const root = process.env.BATCH_RUN_ROOT || runRoot;
  let pointerPath = process.env.BATCH_ACTIVE_RUN_FILE || activeRunFile;
  if (!process.env.BATCH_ACTIVE_RUN_FILE) {
    try {
      const guard = JSON.parse(await readFile(process.env.BATCH_AUTOSTART_STATUS_FILE || autostartStatusFile, "utf8")) as RawStatus;
      const fromGuard = asString(guard.active_run_file);
      if (fromGuard) {
        const path = resolve(fromGuard);
        const within = relative(resolve(root), path);
        if (!within || within === ".." || within.startsWith(".." + sep) || isAbsolute(within) || basename(path) !== "active_run.json")
          throw new Error("BATCH_ACTIVE_POINTER_INVALID");
        pointerPath = path;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  const pointer = JSON.parse(await readFile(pointerPath, "utf8")) as RawStatus;
  const selected = asString(pointer.run_directory);
  if (!selected) throw new Error("BATCH_ACTIVE_RUN_MISSING");
  const candidate = resolve(root, selected);
  const inside = relative(resolve(root), candidate);
  if (!inside || inside === ".." || inside.startsWith(".." + sep) || isAbsolute(inside) || !runName.test(basename(candidate)))
    throw new Error("BATCH_ACTIVE_RUN_INVALID");
  return join(candidate, "monitor_status.json");
}
function reasonKo(code: string | null, state: string | null, workerAlive: boolean | null, stale: boolean): string | null {
  if (code === "PDF_QUESTION_BOUNDARY_AMBIGUOUS") return "PDF 문항 경계를 확정하지 못해 중지됐습니다.";
  if (code) return "배치 오류로 중지됐습니다.";
  if (state === "BLOCKED") return "배치가 중지됐습니다.";
  if (workerAlive === false) return "배치 작업이 실행 중이지 않습니다.";
  if (stale) return "배치 상태 갱신이 지연되고 있습니다.";
  return null;
}
export async function readBatchStatus() {
  const checkedAt = new Date().toISOString();
  try {
    const file = await latestStatusFile();
    const raw = JSON.parse(await readFile(file, "utf8")) as RawStatus;
    let result: RawStatus = {};
    try { result = JSON.parse(await readFile(join(dirname(file), "queue_result.json"), "utf8")) as RawStatus; }
    catch { /* A running queue may not have a result yet. */ }
    const state = asString(raw.state);
    const failureCode = asString(raw.failure_code) ??
      (state === "BLOCKED" || state === "FAILED" ? asString(result.failure_code) : null);
    const lastActivityAt = asString(raw.last_activity_at_utc);
    const lastActivityMs = lastActivityAt ? Date.parse(lastActivityAt) : NaN;
    const workerAlive = isAlive(raw.worker_pid);
    const stale = !Number.isFinite(lastActivityMs) || Date.now() - lastActivityMs > staleAfterMs || workerAlive === false;
    const failed = state === "BLOCKED" || state === "FAILED" || Boolean(failureCode);
    const operationalState = failed ? "error" : workerAlive === false ? "stopped" : stale ? "stale" : state === "RUNNING" ? "running" : "unknown";
    const subject = asString(raw.subject);
    const year = asNumber(raw.year);
    const phase = asString(raw.phase);
    const stage = asString(raw.stage);
    return {
      available: true, state, operationalState, phase, stage, subject, year,
      ordinal: asNumber(raw.ordinal), analysisStatus: asString(raw.analysis_status),
      lastActivityAt, checkedAt, stale, workerAlive, failureCode,
      stoppedAt: failed || workerAlive === false ? asString(raw.at_utc) ?? lastActivityAt : null,
      reasonKo: reasonKo(failureCode, state, workerAlive, stale),
      lastWork: { subject, year, phase, stage },
      insertedQuestions: asNumber(raw.inserted_questions_this_campaign),
      deferredQuestions: asNumber(raw.deferred_questions_this_campaign),
    };
  } catch {
    return { available: false, checkedAt, stale: true, operationalState: "unknown" as const };
  }
}

export type BatchStatus = Awaited<ReturnType<typeof readBatchStatus>>;
