#!/usr/bin/env node
// One-minute Windows task calls --check. No DB operation occurs in --preview.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupAll, validateConfig } from './database-backup.mjs';
import { acquireScheduleLock, defaultSchedule, dueSchedule, readSchedule, readScheduleRun, saveSchedule } from '../src/lib/backup-schedule.ts';

const scheduleFile = process.env.FOREST_BACKUP_SCHEDULE_FILE || 'C:/ForestDeploy/config/database-backup-schedule.json';
const statusFile = process.env.FOREST_BACKUP_SCHEDULE_STATE || 'C:/ForestDeploy/state/database-backups/schedule-run.json';
const databaseConfig = 'C:/ForestDeploy/config/database-backup.json';
const safeCode = error => /^[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'SCHEDULE_RUN_FAILED';
const pendingRun = (schedule, previous) => schedule.schedule.enabled && previous?.state === 'waiting' &&
  previous.scheduleRevision === schedule.revision && previous.projects?.some(item => item.state === 'waiting');
const dueAtFor = (schedule, previous, now) => pendingRun(schedule, previous) ? previous.scheduledAt :
  dueSchedule(schedule.schedule, schedule.updatedAt, previous?.scheduledAt ?? null, now);
function writeStatus(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  try { fs.writeFileSync(temporary, JSON.stringify(value), { flag: 'wx' }); fs.renameSync(temporary, file); }
  finally { if (fs.existsSync(temporary)) fs.rmSync(temporary); }
}
export async function tick({ now = new Date(), schedulePath = scheduleFile, statusPath = statusFile,
  loadConfig = () => validateConfig(JSON.parse(fs.readFileSync(databaseConfig, 'utf8'))), runBackupAll = backupAll,
  preview = false } = {}) {
  let schedule = readSchedule({ file: schedulePath, now });
  let previous = readScheduleRun({ file: statusPath });
  if (preview) return { state: 'preview', schedule, lastRun: previous,
    dueAt: dueAtFor(schedule, previous, now) };
  if (schedule.revision === 'initial') {
    try { schedule = saveSchedule(defaultSchedule, 'initial', { file: schedulePath, now }); }
    catch (error) { if (error.message !== 'SCHEDULE_CONFLICT') throw error; schedule = readSchedule({ file: schedulePath, now }); }
  }
  const lockFile = `${statusPath}.lock`;
  if (previous?.state === 'running') {
    let repair;
    try { repair = acquireScheduleLock(lockFile); }
    catch (error) { if (error.message === 'SCHEDULE_CONFLICT') return { state: 'busy' }; throw error; }
    try {
      const latest = readScheduleRun({ file: statusPath });
      if (latest?.state === 'running') {
        writeStatus(statusPath, { version: 1, ...latest, state: 'failed',
          finishedAt: now.toISOString(), failureCode: 'SCHEDULE_INTERRUPTED' });
      }
      previous = readScheduleRun({ file: statusPath });
    } finally { repair.release(); }
  }
  const dueAt = dueAtFor(schedule, previous, now);
  if (!dueAt) return { state: schedule.schedule.enabled ? 'not_due' : 'disabled', nextRunAt: schedule.nextRunAt };
  let lock;
  try { lock = acquireScheduleLock(lockFile); }
  catch (error) { if (error.message === 'SCHEDULE_CONFLICT') return { state: 'busy' }; throw error; }
  try {
    schedule = readSchedule({ file: schedulePath, now });
    const latest = readScheduleRun({ file: statusPath });
    const confirmed = dueAtFor(schedule, latest, now);
    if (!confirmed) return { state: 'not_due', nextRunAt: schedule.nextRunAt };
    const completed = pendingRun(schedule, latest) ? latest.projects.filter(item => item.state !== 'waiting') : [];
    const base = { version: 1, scheduledAt: confirmed, scheduleRevision: schedule.revision,
      startedAt: pendingRun(schedule, latest) ? latest.startedAt : now.toISOString(), finishedAt: null, state: 'running', failureCode: null,
      projects: completed };
    writeStatus(statusPath, base);
    try {
      const results = await runBackupAll(loadConfig(), { trigger: 'scheduled', skipProjectIds: completed.map(item => item.projectId) });
      const projects = [...completed, ...(Array.isArray(results) ? results.map(item => ({ projectId: item.projectId,
        state: item.state, failureCode: item.failureCode ?? null })) : [])];
      const waiting = projects.some(item => item.state === 'waiting');
      const failed = !Array.isArray(results) || projects.some(item => item.state === 'failed');
      const result = { ...base, state: waiting ? 'waiting' : failed ? 'failed' : 'success',
        finishedAt: waiting ? null : new Date().toISOString(),
        failureCode: waiting ? projects.find(item => item.state === 'waiting')?.failureCode ?? 'DB_OPERATION_BUSY' : failed ? 'SCHEDULE_BACKUP_FAILED' : null,
        projects };
      writeStatus(statusPath, result);
      return result;
    } catch (error) {
      const result = { ...base, state: 'failed', finishedAt: new Date().toISOString(), failureCode: safeCode(error) };
      writeStatus(statusPath, result);
      return result;
    }
  } finally { lock.release(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || !['--check', '--preview'].includes(process.argv[2])) {
    console.log(JSON.stringify({ state: 'failed', failureCode: 'ARGUMENT_INVALID' })); process.exitCode = 2;
  } else {
    try {
      const result = await tick({ preview: process.argv[2] === '--preview' });
      console.log(JSON.stringify(result));
      if (result.state === 'failed') process.exitCode = 1;
    } catch (error) {
      console.log(JSON.stringify({ state: 'failed', failureCode: safeCode(error) })); process.exitCode = 1;
    }
  }
}
