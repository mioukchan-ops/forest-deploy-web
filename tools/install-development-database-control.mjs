#!/usr/bin/env node
// Fixed-path helper installer. Default is read-only; --apply requires a reviewed operator run.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { apply: { type: 'boolean', default: false }, component: { type: 'string', default: 'database-control' } }, strict: true, allowPositionals: false });
const apply = values.apply;
const component = values.component;
const components = { 'database-control': ['database-control-development.mjs', 'database-control-development.mjs'],
  receiver: ['development-receiver.mjs', 'tools\\development-receiver.mjs'],
  'database-transfer': ['database-transfer-development.mjs', 'database-transfer-development.mjs'] };
if (!Object.hasOwn(components, component)) throw Error('COMPONENT_INVALID');
const [sourceName, targetName] = components[component];
const drive = path.win32.parse(process.env.SystemRoot ?? '').root;
if (drive.toUpperCase() !== 'C:\\') throw Error('OPERATING_HOST_REQUIRED');
const source = path.join(path.dirname(fileURLToPath(import.meta.url)), sourceName);
const bytes = fs.readFileSync(source);
if (!bytes.length || bytes.length > 128 * 1024) throw Error('SOURCE_SIZE_INVALID');
const digest = createHash('sha256').update(bytes).digest('hex');
const ssh = path.win32.join(drive, 'Program Files', 'OpenSSH', 'ssh.exe');
const scp = path.win32.join(drive, 'Program Files', 'OpenSSH', 'scp.exe');
const upload = `D:/ForestDeploy/deployed/installation/${component}/incoming-${randomUUID()}.mjs`;
const remoteScript = upload.replace(/\.mjs$/, '.ps1');
const script = String.raw`
$ErrorActionPreference='Stop'
if($env:COMPUTERNAME -ne 'DESKTOP-67ORG8L'){throw 'DEV_HOST_REQUIRED'}
$root='D:\ForestDeploy\deployed'
$folder=Join-Path $root 'installation\${component}'
$target=Join-Path $root '${targetName}'
$expected='${digest}'
$upload='${upload}'
foreach($file in @('D:\ForestDeploy\runtime\node-v24.21.0-win-x64\node.exe','D:\ForestDeploy\environments\resource-admission.mjs','D:\ForestDeploy\environments\select-environment.mjs','D:\ForestDeploy\environments\vendor\supabase\564eab8ad7840b13324f68b1bfac074ef8d51c21\docker\docker-compose.yml')){
  if(-not (Test-Path -LiteralPath $file -PathType Leaf)){throw 'DEV_DEPENDENCY_MISSING'}
}
if(-not (Test-Path -LiteralPath $root -PathType Container)){throw 'DEV_ROOT_MISSING'}
$prior=$null
if(Test-Path -LiteralPath $target){
  $item=Get-Item -LiteralPath $target
  if(-not $item.PSIsContainer -and -not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)){
    $prior=(Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()
  }else{throw 'DEV_TARGET_INVALID'}
}
if(-not ${apply ? '$true' : '$false'}){
  @{status='PREFLIGHT_PASS';expectedSha256=$expected;existingSha256=$prior;dependencies='PASS'}|ConvertTo-Json -Compress
  return
}
if(-not (Test-Path -LiteralPath $folder)){New-Item -ItemType Directory -Path $folder -Force|Out-Null}
$lock=Join-Path $folder 'install.lock'
$handle=$null
try{$handle=[IO.File]::Open($lock,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)}
catch{throw 'INSTALL_BUSY'}
$stage=$null;$previous=$null;$changed=$false;$reviewRequired=$false;$phase='VERIFY_UPLOAD'
try{
  $item=Get-Item -LiteralPath $upload -ErrorAction Stop
  if($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Length -le 0 -or $item.Length -gt 131072){throw 'SOURCE_SIZE_INVALID'}
  if((Get-FileHash -LiteralPath $upload -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw 'SOURCE_HASH_MISMATCH'}
  $phase='CREATE_STAGE'
  $stamp=[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')+'-'+[guid]::NewGuid().ToString('N')
  $stage=Join-Path $folder $stamp
  New-Item -ItemType Directory -Path $stage|Out-Null
  $candidate=Join-Path $stage 'candidate.mjs'
  Copy-Item -LiteralPath $upload -Destination $candidate -ErrorAction Stop
  if((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw 'CANDIDATE_HASH_MISMATCH'}
  if($prior){
    $phase='BACKUP_TARGET'
    $previous=Join-Path $stage 'previous.mjs'
    Copy-Item -LiteralPath $target -Destination $previous -ErrorAction Stop
    if((Get-FileHash -LiteralPath $previous -Algorithm SHA256).Hash.ToLowerInvariant() -ne $prior){throw 'BACKUP_HASH_MISMATCH'}
    if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant() -ne $prior){throw 'TARGET_CHANGED_DURING_INSTALL'}
    $phase='REPLACE_TARGET'
    Set-Acl -LiteralPath $candidate -AclObject (Get-Acl -LiteralPath $target)
    $atomicPrevious=Join-Path $stage 'replaced.previous.mjs'
    [IO.File]::Replace($candidate,$target,$atomicPrevious)
    $changed=$true
    if((Get-FileHash -LiteralPath $atomicPrevious -Algorithm SHA256).Hash.ToLowerInvariant() -ne $prior){throw 'REPLACED_BACKUP_HASH_MISMATCH'}
  }else{
    if(Test-Path -LiteralPath $target){throw 'TARGET_CHANGED_DURING_INSTALL'}
    [IO.File]::Move($candidate,$target)
    $changed=$true
  }
  $phase='VERIFY_INSTALLED'
  if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw 'INSTALLED_HASH_MISMATCH'}
  $receipt=Join-Path $folder 'latest.json'
  $phase='WRITE_RECEIPT'
  if(Test-Path -LiteralPath $receipt){Copy-Item -LiteralPath $receipt -Destination (Join-Path $stage 'latest.before.json') -ErrorAction Stop}
  $record=@{installedSha256=$expected;previousPath=$previous;previousSha256=$prior;installedAt=[DateTime]::UtcNow.ToString('o')}
  $temp=Join-Path $stage 'latest.new.json'
  [IO.File]::WriteAllText($temp,($record|ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
  Copy-Item -LiteralPath $temp -Destination ($receipt+'.new') -ErrorAction Stop
  if(Test-Path -LiteralPath $receipt){[IO.File]::Replace(($receipt+'.new'),$receipt,(Join-Path $stage 'latest.replaced.json'))}
  else{[IO.File]::Move(($receipt+'.new'),$receipt)}
  @{status='INSTALLED';installedSha256=$expected;existingSha256=$prior;backupVerified=($null -eq $prior -or (Get-FileHash -LiteralPath $previous -Algorithm SHA256).Hash.ToLowerInvariant() -eq $prior)}|ConvertTo-Json -Compress
}catch{
  $failure=$_
  if($changed){
    try{
      if($prior -and $previous -and (Test-Path -LiteralPath $previous)){Copy-Item -LiteralPath $previous -Destination $target -Force -ErrorAction Stop}
      elseif((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant() -eq $expected){Remove-Item -LiteralPath $target -Force}
    }catch{$reviewRequired=$true;throw 'INSTALL_RECOVERY_REQUIRES_OPERATOR'}
  }
  @{status='FAILED';code='INSTALL_FAILED';stage=$phase;exceptionType=$failure.Exception.GetType().Name;innerType=$(if($failure.Exception.InnerException){$failure.Exception.InnerException.GetType().Name}else{$null});hresult=$failure.Exception.HResult}|ConvertTo-Json -Compress
  throw 'INSTALL_FAILED'
}finally{
  $handle.Dispose()
  if(Test-Path -LiteralPath $upload){Remove-Item -LiteralPath $upload -Force}
  if(-not $reviewRequired){Remove-Item -LiteralPath $lock -Force}
}
`;
function remote(command) {
  return spawnSync(ssh, ['forest-development-history', 'powershell.exe', '-NoProfile', '-NonInteractive', '-EncodedCommand',
    Buffer.from(command, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 120000, maxBuffer: 4096 });
}
const localScript = path.join(os.tmpdir(), `forest-db-helper-install-${randomUUID()}.ps1`);
let result;
try {
  if (apply) {
    const prepare = remote(`$ErrorActionPreference='Stop';if($env:COMPUTERNAME -ne 'DESKTOP-67ORG8L'){throw 'DEV_HOST_REQUIRED'};$folder='D:/ForestDeploy/deployed/installation/${component}';if(-not(Test-Path -LiteralPath 'D:/ForestDeploy/deployed' -PathType Container)){throw 'DEV_ROOT_MISSING'};New-Item -ItemType Directory -Path $folder -Force|Out-Null`);
    if (prepare.error || prepare.status !== 0) throw Error('REMOTE_UPLOAD_PREPARE_FAILED');
    fs.writeFileSync(localScript, script, { encoding: 'utf8', flag: 'wx' });
    for (const [local, remotePath] of [[source, upload], [localScript, remoteScript]]) {
      const copied = spawnSync(scp, [local, `forest-development-history:${remotePath}`], { encoding: 'utf8', windowsHide: true, timeout: 120000, maxBuffer: 4096 });
      if (copied.error || copied.status !== 0) throw Error('REMOTE_UPLOAD_FAILED');
    }
    result = remote(`&([scriptblock]::Create([IO.File]::ReadAllText('${remoteScript}')))`);
  } else result = remote(`$ErrorActionPreference='Stop';if($env:COMPUTERNAME -ne 'DESKTOP-67ORG8L'){throw 'DEV_HOST_REQUIRED'};foreach($p in @('D:/ForestDeploy/deployed','D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe','D:/ForestDeploy/environments/resource-admission.mjs','D:/ForestDeploy/environments/select-environment.mjs','D:/ForestDeploy/environments/vendor/supabase/564eab8ad7840b13324f68b1bfac074ef8d51c21/docker/docker-compose.yml')){if(-not(Test-Path -LiteralPath $p)){throw 'DEV_DEPENDENCY_MISSING'}};$target='D:/ForestDeploy/deployed/${targetName.replaceAll('\\', '/')}';$prior=if(Test-Path -LiteralPath $target){(Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant()}else{$null};@{status='PREFLIGHT_PASS';expectedSha256='${digest}';existingSha256=$prior;dependencies='PASS'}|ConvertTo-Json -Compress`);
} finally {
  if (fs.existsSync(localScript)) fs.rmSync(localScript);
  if (apply) remote(`if($env:COMPUTERNAME -eq 'DESKTOP-67ORG8L'){Remove-Item -LiteralPath '${remoteScript}' -Force -ErrorAction SilentlyContinue;Remove-Item -LiteralPath '${upload}' -Force -ErrorAction SilentlyContinue}`);
}
let output;
try { output = JSON.parse(result.stdout.trim().replace(/^\uFEFF/, '').split(/\r?\n/).at(-1)); } catch { output = null; }
if (result.error || result.status !== 0 || !output || output.expectedSha256 !== digest && output.installedSha256 !== digest ||
  apply && output.status !== 'INSTALLED' || !apply && output.status !== 'PREFLIGHT_PASS') {
  const safe = `${result.stdout}\n${result.stderr}`.match(/\b(?:DEV|SOURCE|TARGET|INSTALL)_[A-Z_]+\b/)?.[0];
  console.log(JSON.stringify({ status: 'FAILED', code: result.error ? 'SSH_UNAVAILABLE' : output?.code ?? safe ?? 'REMOTE_INSTALL_OR_PREFLIGHT_FAILED',
    stage: output?.stage, exceptionType: output?.exceptionType, innerType: output?.innerType, hresult: output?.hresult,
    exitCode: result.status, stdoutBytes: result.stdout?.length ?? 0, stderrBytes: result.stderr?.length ?? 0,
    diagnostic: result.stderr?.length < 120 ? result.stderr.trim() : undefined }));
  process.exitCode = 1;
} else console.log(JSON.stringify({ status: output.status, expectedSha256: digest,
  existingSha256: output.existingSha256 ?? null, backupVerified: output.backupVerified ?? null }));
