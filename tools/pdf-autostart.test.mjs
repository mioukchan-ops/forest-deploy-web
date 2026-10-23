import assert from 'node:assert/strict';
import test from 'node:test';
import { decideStartup, parseTaskAction } from './pdf-autostart.mjs';

const base = {
  taskState: 'Ready', stop: false, resultExists: false, failureCode: '',
  blockedEvent: false, hostState: 'HOST_RUNNING', hostBeforeBoot: true,
  journalExists: true, startedEvent: true, analysisEvent: true,
  planMatches: true, workerCount: 0,
};

test('only a reviewed interrupted run is a resume candidate', () => {
  assert.deepEqual(decideStartup(base), { status: 'resume_candidate', reasonCode: null });
});

test('blocked and completed runs never restart', () => {
  assert.equal(decideStartup({ ...base, resultExists: true, failureCode: 'PDF_QUESTION_BOUNDARY_AMBIGUOUS' }).reasonCode,
    'PDF_QUESTION_BOUNDARY_AMBIGUOUS');
  assert.equal(decideStartup({ ...base, resultExists: true }).reasonCode, 'QUEUE_TERMINAL');
  assert.equal(decideStartup({ ...base, blockedEvent: true }).reasonCode, 'QUEUE_BLOCKED_EVENT');
});

test('operator stop and active worker prevent duplicate work', () => {
  assert.equal(decideStartup({ ...base, stop: true }).reasonCode, 'OPERATOR_STOP');
  assert.equal(decideStartup({ ...base, workerCount: 1 }).reasonCode, 'WORKER_ALREADY_PRESENT');
  assert.equal(decideStartup({ ...base, taskState: 'Running' }).reasonCode, 'TASK_NOT_READY');
});

test('unproven interruption and incomplete journal stay stopped', () => {
  assert.equal(decideStartup({ ...base, hostState: 'HOST_FINISHED' }).reasonCode, 'INTERRUPTION_NOT_PROVEN');
  assert.equal(decideStartup({ ...base, hostBeforeBoot: false }).reasonCode, 'JOURNAL_REVIEW_REQUIRED');
  assert.equal(decideStartup({ ...base, analysisEvent: false }).reasonCode, 'JOURNAL_REVIEW_REQUIRED');
  assert.equal(decideStartup({ ...base, planMatches: false }).reasonCode, 'JOURNAL_REVIEW_REQUIRED');
});

test('task action rejects arbitrary executable and config path', () => {
  const argumentsLine = [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File',
    'C:/ForestServer/workers/edu-ai-pdf-r31/source/tool/problem_factory/start_pdf_queue_task.ps1',
    '-Mode', 'Host', '-ConfigFile', 'C:/Windows/Temp/config.json',
    '-ConfigSha256', 'a'.repeat(64),
  ].map((value) => `"${value}"`).join(' ');
  assert.throws(() => parseTaskAction({ execute: 'cmd.exe', workingDirectory: 'C:/ForestServer/workers/edu-ai-pdf-r31/source', arguments: argumentsLine }),
    /TASK_ACTION_INVALID/);
  assert.throws(() => parseTaskAction({ execute: 'powershell.exe', workingDirectory: 'C:/ForestServer/workers/edu-ai-pdf-r31/source', arguments: argumentsLine }),
    /PATH_OUTSIDE_ALLOWLIST/);
});
