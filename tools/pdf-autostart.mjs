import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = "C:/ForestServer/workers/edu-ai-pdf-r31/source";
const artifacts = path.win32.join(root, "artifacts/high_quality_2020_2027_expansion");
const taskName = "EduAI-PDF-Queue";
const stateFile = "C:/ForestDeploy/state/pdf-autostart-status.json";
const lockFile = "C:/ForestDeploy/state/pdf-autostart.lock";

function powershell(source) {
  const encoded = Buffer.from(source, "utf16le").toString("base64");
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
    { encoding: "utf8", windowsHide: true, timeout: 15000 });
  if (result.error || result.status !== 0) throw Error("TASK_QUERY_FAILED");
  return result.stdout.trim();
}

function safePath(value, base) {
  if (typeof value !== "string" || !path.win32.isAbsolute(value)) throw Error("PATH_INVALID");
  const resolved = path.win32.resolve(value);
  const allowed = path.win32.resolve(base);
  if (!resolved.toLowerCase().startsWith(`${allowed.toLowerCase()}\\`)) throw Error("PATH_OUTSIDE_ALLOWLIST");
  if (fs.existsSync(resolved) && fs.realpathSync.native(resolved).toLowerCase() !== resolved.toLowerCase())
    throw Error("PATH_LINK_REJECTED");
  return resolved;
}

const hash = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));

export function parseTaskAction(action) {
  if (!action || !/powershell\.exe$/i.test(action.execute ?? "") ||
    path.win32.resolve(action.workingDirectory ?? "").toLowerCase() !== path.win32.resolve(root).toLowerCase())
    throw Error("TASK_ACTION_INVALID");
  const tokens = [...String(action.arguments ?? "").matchAll(/"([^"]*)"/g)].map((match) => match[1]);
  if (tokens.length !== 13 || tokens.join(" ") !== action.arguments.trim().replaceAll('"', "") ||
    tokens.slice(0, 6).join("|").toLowerCase() !== "-noprofile|-executionpolicy|bypass|-windowstyle|hidden|-file" ||
    tokens[7] !== "-Mode" || tokens[8] !== "Host" || tokens[9] !== "-ConfigFile" ||
    tokens[11] !== "-ConfigSha256" || !/^[a-f0-9]{64}$/i.test(tokens[12])) throw Error("TASK_ACTION_INVALID");
  if (path.win32.resolve(tokens[6]).toLowerCase() !==
    path.win32.join(root, "tool/problem_factory/start_pdf_queue_task.ps1").toLowerCase()) throw Error("TASK_ACTION_INVALID");
  return { configFile: safePath(tokens[10], artifacts), configSha256: tokens[12].toLowerCase() };
}

export function decideStartup(input) {
  if (input.taskState !== "Ready") return { status: "skipped", reasonCode: "TASK_NOT_READY" };
  if (input.stop) return { status: "skipped", reasonCode: "OPERATOR_STOP" };
  if (input.resultExists) return { status: "skipped", reasonCode: input.failureCode || "QUEUE_TERMINAL" };
  if (input.blockedEvent) return { status: "skipped", reasonCode: "QUEUE_BLOCKED_EVENT" };
  if (input.hostState !== "HOST_RUNNING" && input.hostState !== "HOST_DRAINING")
    return { status: "skipped", reasonCode: "INTERRUPTION_NOT_PROVEN" };
  if (!input.hostBeforeBoot || !input.journalExists || !input.startedEvent || !input.analysisEvent || !input.planMatches)
    return { status: "skipped", reasonCode: "JOURNAL_REVIEW_REQUIRED" };
  if (input.workerCount !== 0) return { status: "skipped", reasonCode: "WORKER_ALREADY_PRESENT" };
  return { status: "resume_candidate", reasonCode: null };
}

function readContext() {
  const task = readJsonFromPowerShell(`$t=Get-ScheduledTask -TaskName '${taskName}' -ErrorAction Stop;[pscustomobject]@{state=[string]$t.State;execute=$t.Actions[0].Execute;arguments=$t.Actions[0].Arguments;workingDirectory=$t.Actions[0].WorkingDirectory;principal=$t.Principal.UserId;logonType=[string]$t.Principal.LogonType}|ConvertTo-Json -Compress`);
  if (task.logonType !== "Interactive" || task.principal.toLowerCase().split("\\").at(-1) !== os.userInfo().username.toLowerCase())
    throw Error("INTERACTIVE_USER_REQUIRED");
  const { configFile, configSha256 } = parseTaskAction(task);
  if (hash(configFile) !== configSha256) throw Error("CONFIG_HASH_DRIFT");
  const config = readJson(configFile);
  if (config.task_name !== taskName || config.schema_version !== "pdf-queue-task-v1" ||
    !/^[a-f0-9]{64}$/i.test(config.plan_sha256 ?? "")) throw Error("CONFIG_INVALID");
  const run = safePath(config.run_directory, artifacts);
  const state = safePath(config.state_directory, artifacts);
  const review = safePath(config.review_state_directory, artifacts);
  const plan = safePath(config.plan_file, artifacts);
  if (hash(plan) !== config.plan_sha256.toLowerCase()) throw Error("PLAN_HASH_DRIFT");
  const pointerFile = path.win32.join(review, "active_run.json");
  if (!fs.existsSync(pointerFile)) throw Error("ACTIVE_RUN_MISSING");
  const active = safePath(readJson(pointerFile).run_directory, artifacts);
  const stop = [run, state, review, active].some((dir) => fs.existsSync(path.win32.join(dir, "STOP")));
  const resultFile = path.win32.join(active, "queue_result.json");
  const resultExists = fs.existsSync(resultFile);
  const result = resultExists ? readJson(resultFile) : null;
  const hostFile = path.win32.join(state, "task_host_status.json");
  const host = fs.existsSync(hostFile) ? readJson(hostFile) : {};
  const eventsFile = path.win32.join(active, "events.jsonl");
  const journalExists = fs.existsSync(eventsFile) && fs.statSync(eventsFile).size <= 10_000_000;
  const events = journalExists ? fs.readFileSync(eventsFile, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
  const workerCount = Number(powershell(`@(Get-CimInstance Win32_Process -ErrorAction Stop|Where-Object {$_.Name -in @('dart.exe','dartvm.exe','dartaotruntime.exe') -and $_.CommandLine -match 'run_pdf_yearly_queue\\.dart' -and $_.CommandLine -like '*edu-ai-pdf-r31*'}).Count`));
  if (!Number.isSafeInteger(workerCount)) throw Error("WORKER_QUERY_FAILED");
  return { taskState: task.state, stop, resultExists, failureCode: result?.failure_code ?? "",
    activeRunFile: pointerFile, runDirectory: active, configFile,
    blockedEvent: events.some((event) => event.event === "QUEUE_BLOCKED" || Boolean(event.failure_code)),
    hostState: host.state, hostBeforeBoot: Number.isFinite(Date.parse(host.at_utc)) &&
      Date.parse(host.at_utc) < Date.now() - os.uptime() * 1000,
    journalExists, startedEvent: events[0]?.event === "QUEUE_STARTED",
    analysisEvent: events.some((event) => String(event.event).startsWith("SUBJECT_ANALYSIS_")),
    planMatches: events[0]?.plan_sha256 === config.plan_sha256, workerCount };
}

function readJsonFromPowerShell(script) { return JSON.parse(powershell(script)); }

export function main(args = process.argv.slice(2)) {
  if (args.length > 1 || (args.length === 1 && !["--check", "--start"].includes(args[0]))) throw Error("ARGUMENT_INVALID");
  let decision, context;
  try { context = readContext(); decision = decideStartup(context); }
  catch (error) { decision = { status: "skipped", reasonCode: /^[A-Z_]+$/.test(error.message) ? error.message : "PREFLIGHT_FAILED" }; }
  if (args[0] === "--start" && decision.status === "resume_candidate") {
    let lock;
    try {
      fs.mkdirSync(path.win32.dirname(lockFile), { recursive: true });
      lock = fs.openSync(lockFile, "wx");
      context = readContext();
      decision = decideStartup(context);
      if (decision.status === "resume_candidate") {
        powershell(`Start-ScheduledTask -TaskName '${taskName}' -ErrorAction Stop`);
        decision = { status: "start_requested", reasonCode: null };
      }
    } catch (error) {
      decision = { status: "skipped", reasonCode: error.code === "EEXIST" ? "GUARD_ALREADY_RUNNING" : "TASK_START_FAILED" };
    } finally {
      if (lock !== undefined) { fs.closeSync(lock); fs.unlinkSync(lockFile); }
    }
  }
  const state = decision.status === "start_requested" ? "START_REQUESTED" :
    decision.status === "resume_candidate" ? "WAITING" :
    context?.taskState === "Running" ? "RUNNING" :
    decision.reasonCode === "TASK_START_FAILED" || decision.reasonCode === "PREFLIGHT_FAILED" ? "FAILED" : "STOPPED";
  const status = { state, failure_code: decision.reasonCode, start_requested: decision.status === "start_requested",
    active_run_file: context?.activeRunFile ?? null, run_directory: context?.runDirectory ?? null,
    config_file: context?.configFile ?? null, checked_at_utc: new Date().toISOString() };
  fs.mkdirSync(path.win32.dirname(stateFile), { recursive: true });
  const temporary = `${stateFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(status));
  fs.renameSync(temporary, stateFile);
  console.log(JSON.stringify(status));
  return status;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
