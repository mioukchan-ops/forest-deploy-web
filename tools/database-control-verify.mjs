#!/usr/bin/env node
// Read-only post-install check. No Docker mutation, scheduled-task change, or DB query with writes.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const drive = path.win32.parse(process.env.SystemRoot ?? '').root;
if (drive.toUpperCase() !== 'C:\\') throw Error('OPERATING_HOST_REQUIRED');
const source = path.dirname(fileURLToPath(import.meta.url));
const installed = path.win32.join(drive, 'ForestDeploy', 'tools');
const ssh = path.win32.join(drive, 'Program Files', 'OpenSSH', 'ssh.exe');
const node = 'D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const remoteTool = 'D:/ForestDeploy/deployed/database-control-development.mjs';
const ids = ['vastForest', 'vastForest-erp', 'dongMng-web', 'edu-ai'];
const localFiles = ['database-control-worker.mjs', 'database-operation-gate.mjs', 'build-worker.mjs', 'database-backup.mjs'];
function sha(file) { return createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function remote(args) {
  const result = spawnSync(ssh, ['forest-development-history', ...args],
    { encoding: 'utf8', windowsHide: true, timeout: 25000, maxBuffer: 8192 });
  if (result.error || result.status !== 0 || result.stdout.length > 8192) throw Error('REMOTE_READ_UNAVAILABLE');
  try { return JSON.parse(result.stdout.trim().replace(/^\uFEFF/, '')); } catch { throw Error('REMOTE_READ_INVALID'); }
}
const local = localFiles.map(name => {
  const expected = sha(path.join(source, name));
  const target = path.win32.join(installed, name);
  return { name, match: fs.existsSync(target) && sha(target) === expected };
});
const expected = sha(path.join(source, 'database-control-development.mjs'));
// The installer owns this fixed receipt and its timestamped backup beneath the same installation directory.
const script = String.raw`
$ErrorActionPreference='Stop'
$root='D:\ForestDeploy\deployed\installation\database-control'
$receipt=Join-Path $root 'latest.json'
$installed='D:\ForestDeploy\deployed\database-control-development.mjs'
if(-not (Test-Path -LiteralPath $receipt) -or -not (Test-Path -LiteralPath $installed)){exit 7}
$r=Get-Content -LiteralPath $receipt -Raw -Encoding UTF8|ConvertFrom-Json
$hash=(Get-FileHash -LiteralPath $installed -Algorithm SHA256).Hash.ToLowerInvariant()
$backupOk=$false
if($r.previousPath -and $r.previousSha256 -match '^[a-f0-9]{64}$'){
  $previous=[IO.Path]::GetFullPath([string]$r.previousPath)
  $prefix=[IO.Path]::GetFullPath($root).TrimEnd([char]'\')+'\'
  if($previous.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $previous)){
    $item=Get-Item -LiteralPath $previous
    if(-not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){
      $backupOk=((Get-FileHash -LiteralPath $previous -Algorithm SHA256).Hash.ToLowerInvariant() -eq $r.previousSha256)
    }
  }
}elseif($null -eq $r.previousPath -and $null -eq $r.previousSha256){$backupOk=$true}
@{installedSha256=$hash;receiptSha256=$r.installedSha256;backupVerified=$backupOk}|ConvertTo-Json -Compress
`;
let remoteInstall;
try { remoteInstall = remote(['powershell.exe', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]); }
catch { remoteInstall = { installedSha256: null, receiptSha256: null, backupVerified: false }; }
const development = ids.map(id => {
  try {
    const response = remote([node, remoteTool, id, 'status']);
    return { id, state: response.status === 'ok' && ['running', 'stopped', 'unknown'].includes(response.state) ? response.state : 'unavailable' };
  } catch { return { id, state: 'unavailable' }; }
});
const passed = local.every(item => item.match) && remoteInstall.installedSha256 === expected &&
  remoteInstall.receiptSha256 === expected && remoteInstall.backupVerified === true &&
  development.every(item => item.state !== 'unavailable');
console.log(JSON.stringify({ status: passed ? 'PASS' : 'NOT_VERIFIED', local, remote: {
  helperHashMatch: remoteInstall.installedSha256 === expected, receiptMatch: remoteInstall.receiptSha256 === expected,
  backupVerified: remoteInstall.backupVerified, development } }));
if (!passed) process.exitCode = 1;
