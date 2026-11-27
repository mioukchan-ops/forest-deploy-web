# Reviewed installer for selected deployment backups and editable scheduled DB backup.
# Without -Apply this script only inspects and prints a plan. It never runs a DB backup.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$source = 'D:\ForestFiles\ForestDeploy\source'
$target = 'C:\ForestDeploy'
$server = 'C:\ForestServer'
$node = Join-Path $server 'runtime\node-v24.21.0-win-x64\node.exe'
$hiddenLauncher = 'C:\ForestDevelopment\editor-setup\run-hidden.js'
if (-not (Test-Path -LiteralPath $hiddenLauncher -PathType Leaf)) { throw 'HIDDEN_LAUNCHER_MISSING' }
$stage = Join-Path $server 'scripts\deploy-release.ps1'
$buildRuntime = Join-Path $target 'tools\build-runtime.mjs'
$taskName = 'Forest-Production-DatabaseBackup'
$workerName = 'Forest-DeployWorker'
$queue = Join-Path $target 'queue'
$evidenceRoot = Join-Path $target 'staging\backup-controls\install'
$files = @(
  @{From='tools\operating-release.mjs';To='tools\operating-release.mjs'},
  @{From='tools\deployctl.mjs';To='tools\deployctl.mjs'},
  @{From='tools\deployctl.ps1';To='tools\deployctl.ps1'},
  @{From='tools\development-release.mjs';To='tools\development-release.mjs'},
  @{From='tools\build-worker.mjs';To='tools\build-worker.mjs'},
  @{From='tools\database-backup-scheduler.mjs';To='tools\database-backup-scheduler.mjs'},
  @{From='src\lib\backup-selection.ts';To='src\lib\backup-selection.ts'},
  @{From='src\lib\backup-schedule.ts';To='src\lib\backup-schedule.ts'},
  @{From='src\lib\runtime-path.ts';To='src\lib\runtime-path.ts'},
  @{From='src\lib\deploy-progress.ts';To='src\lib\deploy-progress.ts'}
)
function Hash([string]$file) { return (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash }
function Assert-Idle {
  if ((Get-ScheduledTask -TaskName $workerName -ErrorAction Stop).State -eq 'Running' -or
      (Test-Path -LiteralPath (Join-Path $queue 'worker.lock'))) { throw 'WORKER_BUSY' }
  $jobs = Join-Path $queue 'jobs'
  if (Test-Path -LiteralPath $jobs) {
    foreach ($file in Get-ChildItem -LiteralPath $jobs -Filter '*.json' -File) {
      try { $job = Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8 | ConvertFrom-Json }
      catch { throw 'WORKER_BUSY' }
      if ($job.status -in @('queued','waiting_memory','building','packaging','backing_up','staging','activating')) { throw 'WORKER_BUSY' }
    }
  }
}
if (-not (Test-Path -LiteralPath $node -PathType Leaf) -or -not (Test-Path -LiteralPath $stage -PathType Leaf) -or
    -not (Test-Path -LiteralPath $buildRuntime -PathType Leaf)) { throw 'INSTALL_TARGET_MISSING' }
if ((Resolve-Path -LiteralPath $source).Path.TrimEnd('\') -ne $source -or
    (Resolve-Path -LiteralPath $target).Path.TrimEnd('\') -ne $target) { throw 'INSTALL_PATH_CHANGED' }
$sourceHashes = [ordered]@{}
$targetHashes = [ordered]@{}
foreach ($item in $files) {
  $from = Join-Path $source $item.From
  $to = Join-Path $target $item.To
  if (-not (Test-Path -LiteralPath $from -PathType Leaf)) { throw 'REVIEWED_SOURCE_MISSING' }
  $sourceHashes[$item.From] = Hash $from
  $targetHashes[$item.To] = if (Test-Path -LiteralPath $to -PathType Leaf) { Hash $to } else { $null }
  if ($item.From -like '*.mjs') {
    & $node --check $from
    if ($LASTEXITCODE -ne 0) { throw 'REVIEWED_SOURCE_INVALID' }
  }
}
$stageBeforeHash = Hash $stage
$buildBeforeHash = Hash $buildRuntime
$rawStage = [IO.File]::ReadAllText($stage)
$normalized = $rawStage.Replace("`r`n", "`n")
$needle = @'
   if(-not $item.previousBackup -or $item.previousBackup.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'PREVIOUS_RUNTIME_BACKUP_REQUIRED'}
   $previousEntry=@($selectedProjects|Where-Object id -eq $item.project)
   if($item.previousBackup.directory -ne $previousEntry[0].directory -or $item.previousBackup.registryHash -ne $item.previousRegistryHash -or $item.previousBackup.project -ne $item.project){throw 'PREVIOUS_RUNTIME_BACKUP_MISMATCH'}
'@
$replacement = @'
   $skipPreviousBackup=($item.operatingProof -and $item.operatingProof.version -eq 2 -and $item.operatingProof.backupSelection.source -eq $false)
   if($skipPreviousBackup){
    if($item.previousBackup){throw 'UNEXPECTED_PREVIOUS_BACKUP'}
   }else{
    if(-not $item.previousBackup -or $item.previousBackup.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'PREVIOUS_RUNTIME_BACKUP_REQUIRED'}
    $previousEntry=@($selectedProjects|Where-Object id -eq $item.project)
    if($item.previousBackup.directory -ne $previousEntry[0].directory -or $item.previousBackup.registryHash -ne $item.previousRegistryHash -or $item.previousBackup.project -ne $item.project){throw 'PREVIOUS_RUNTIME_BACKUP_MISMATCH'}
   }
'@
if ($normalized.Split(@($needle), [StringSplitOptions]::None).Count -ne 2) { throw 'STAGE_CONTRACT_CHANGED' }
$patched = $normalized.Replace($needle, $replacement)
$tokens = $null; $errors = $null
[Management.Automation.Language.Parser]::ParseInput($patched, [ref]$tokens, [ref]$errors) | Out-Null
if ($errors.Count -ne 0) { throw 'STAGE_PATCH_INVALID' }
$rawBuild = [IO.File]::ReadAllText($buildRuntime)
$buildNeedle = "NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|ADMIN_APP_URL|STUDENT_APP_URL|ACADEMY_APP_URL|PARENT_APP_URL|APP_ORIGIN"
$buildReplacement = "NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|FOREST_ENVIRONMENT|FOREST_EXPECTED_SUPABASE_URL|ADMIN_APP_URL|STUDENT_APP_URL|ACADEMY_APP_URL|PARENT_APP_URL|APP_ORIGIN"
$validationNeedle = "    if(typeof value!=='string'||value.startsWith('sb_secret_'))throw Error('PRIVATE_BUILD_ENV_REJECTED');"
$validationReplacement = $validationNeedle + "`n    if(name==='FOREST_ENVIRONMENT'&&!['development','local-production'].includes(value))throw Error('PRIVATE_BUILD_ENV_REJECTED');" +
  "`n    if(name==='FOREST_EXPECTED_SUPABASE_URL'&&!/^http:\/\/127\.0\.0\.1:\d{2,5}\/?$/.test(value))throw Error('PRIVATE_BUILD_ENV_REJECTED');"
if ($rawBuild.Split(@($buildNeedle), [StringSplitOptions]::None).Count -ne 2 -or
    $rawBuild.Split(@($validationNeedle), [StringSplitOptions]::None).Count -ne 2) { throw 'BUILD_ADAPTER_CHANGED' }
$patchedBuild = $rawBuild.Replace($buildNeedle, $buildReplacement).Replace($validationNeedle, $validationReplacement)
$patchedBuild | & $node --check --input-type=module -
if ($LASTEXITCODE -ne 0) { throw 'BUILD_PATCH_INVALID' }
$task = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
$worker = Get-ScheduledTask -TaskName $workerName -ErrorAction Stop
if ($task.Actions.Count -ne 1 -or $task.Triggers.Count -ne 1 -or
    $task.Actions[0].Execute -ne $node -or
    $task.Actions[0].Arguments -notlike '*database-backup.mjs*--all --trigger scheduled*') { throw 'BACKUP_TASK_CHANGED' }
Assert-Idle
$newTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
if ($newTrigger.Repetition.Interval -ne 'PT1M' -or $newTrigger.Repetition.Duration) { throw 'MINUTE_TRIGGER_INVALID' }
$newAction = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wscript.exe" -Argument ('//B //NoLogo //E:JScript "' + $hiddenLauncher + '" "' + $node + '" "C:\ForestDeploy\tools\database-backup-scheduler.mjs" --check') -WorkingDirectory (Join-Path $target 'tools')
$plan = [ordered]@{apply=[bool]$Apply;source=$source;target=$target;sourceHashes=$sourceHashes;existingHashes=$targetHashes;
  stageBeforeHash=$stageBeforeHash;stagePatchParser='PASS';buildRuntimeBeforeHash=$buildBeforeHash;buildPatchParser='PASS';backupTaskState=[string]$task.State;
  backupTaskPrincipal=$task.Principal.UserId;backupTaskRunLevel=[string]$task.Principal.RunLevel;
  backupTaskLogonType=[string]$task.Principal.LogonType;workerState=[string]$worker.State;
  newTriggerInterval=[string]$newTrigger.Repetition.Interval;newTriggerDuration=$newTrigger.Repetition.Duration;
  defaultTime='03:00 Asia/Seoul';immediateBackup=$false}
if (-not $Apply) { $plan | ConvertTo-Json -Depth 5; return }
$admin = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'ADMINISTRATOR_REQUIRED' }
Assert-Idle
if ((Hash $stage) -ne $stageBeforeHash) { throw 'STAGE_CHANGED_DURING_REVIEW' }
if ((Hash $buildRuntime) -ne $buildBeforeHash) { throw 'BUILD_ADAPTER_CHANGED' }
foreach ($item in $files) { if ((Hash (Join-Path $source $item.From)) -ne $sourceHashes[$item.From]) { throw 'SOURCE_CHANGED_DURING_REVIEW' } }
$evidence = Join-Path $evidenceRoot ((Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
Copy-Item -LiteralPath $stage -Destination (Join-Path $evidence 'deploy-release.before.ps1')
Copy-Item -LiteralPath $buildRuntime -Destination (Join-Path $evidence 'build-runtime.before.mjs')
$taskBeforeXml = Export-ScheduledTask -TaskName $taskName
$workerBeforeXml = Export-ScheduledTask -TaskName $workerName
[IO.File]::WriteAllText((Join-Path $evidence 'database-backup-task.before.xml'), $taskBeforeXml)
[IO.File]::WriteAllText((Join-Path $evidence 'deploy-worker-task.before.xml'), $workerBeforeXml)
foreach ($item in $files) {
  $from = Join-Path $source $item.From; $to = Join-Path $target $item.To
  if (Test-Path -LiteralPath $to -PathType Leaf) {
    $before = Join-Path $evidence ($item.To.Replace('\','-') + '.before')
    Copy-Item -LiteralPath $to -Destination $before
    if ((Hash $before) -ne $targetHashes[$item.To]) { throw 'INSTALL_BACKUP_MISMATCH' }
  }
  New-Item -ItemType Directory -Path (Split-Path $to -Parent) -Force | Out-Null
  Copy-Item -LiteralPath $from -Destination $to -Force
  if ((Hash $to) -ne $sourceHashes[$item.From]) { throw 'INSTALLED_TOOL_HASH_MISMATCH' }
}
$stageTemp = "$stage.backup-controls.tmp"
try {
  [IO.File]::WriteAllText($stageTemp, $patched, (New-Object Text.UTF8Encoding($false)))
  if ((Hash $stage) -ne $stageBeforeHash) { throw 'STAGE_CHANGED_DURING_REVIEW' }
  Move-Item -LiteralPath $stageTemp -Destination $stage -Force
} finally { if (Test-Path -LiteralPath $stageTemp) { Remove-Item -LiteralPath $stageTemp } }
$buildTemp = "$buildRuntime.backup-controls.tmp"
try {
  [IO.File]::WriteAllText($buildTemp, $patchedBuild, (New-Object Text.UTF8Encoding($false)))
  if ((Hash $buildRuntime) -ne $buildBeforeHash) { throw 'BUILD_ADAPTER_CHANGED' }
  Move-Item -LiteralPath $buildTemp -Destination $buildRuntime -Force
} finally { if (Test-Path -LiteralPath $buildTemp) { Remove-Item -LiteralPath $buildTemp } }
$scheduleConfig = Join-Path $target 'config\database-backup-schedule.json'
if (-not (Test-Path -LiteralPath $scheduleConfig)) {
  $init = "import {defaultSchedule,saveSchedule} from 'file:///C:/ForestDeploy/src/lib/backup-schedule.ts'; saveSchedule(defaultSchedule,'initial');"
  & $node --input-type=module -e $init
  if ($LASTEXITCODE -ne 0) { throw 'SCHEDULE_INIT_FAILED' }
}
$preview = & $node (Join-Path $target 'tools\database-backup-scheduler.mjs') --preview
$previewValue = $preview | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $previewValue.state -ne 'preview' -or $previewValue.dueAt) { throw 'SCHEDULE_PREVIEW_FAILED' }
[IO.File]::WriteAllText((Join-Path $evidence 'schedule-preview.json'), ($preview | Select-Object -Last 1))
if ((Export-ScheduledTask -TaskName $taskName) -ne $taskBeforeXml) { throw 'BACKUP_TASK_CHANGED' }
Set-ScheduledTask -TaskName $taskName -Action $newAction -Trigger $newTrigger -ErrorAction Stop | Out-Null
$taskAfter = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
$taskAfterXml = Export-ScheduledTask -TaskName $taskName
[IO.File]::WriteAllText((Join-Path $evidence 'database-backup-task.after.xml'), $taskAfterXml)
$beforeXml = [xml]$taskBeforeXml; $afterXml = [xml]$taskAfterXml
if ($taskAfter.Principal.UserId -ne $task.Principal.UserId -or $taskAfter.Principal.LogonType -ne $task.Principal.LogonType -or
    $taskAfter.Principal.RunLevel -ne $task.Principal.RunLevel -or $taskAfter.Triggers.Count -ne 1 -or
    $taskAfter.Triggers[0].Repetition.Interval -ne 'PT1M' -or $taskAfter.Triggers[0].Repetition.Duration -or
    $beforeXml.Task.Principals.InnerXml -ne $afterXml.Task.Principals.InnerXml -or
    $beforeXml.Task.Settings.InnerXml -ne $afterXml.Task.Settings.InnerXml) { throw 'BACKUP_TASK_VERIFY_FAILED' }
if ((Export-ScheduledTask -TaskName $workerName) -ne $workerBeforeXml) { throw 'WORKER_TASK_CHANGED' }
Assert-Idle
Start-ScheduledTask -TaskName $workerName -ErrorAction Stop
$result = [ordered]@{installed=$true;evidence=$evidence;stageBeforeHash=$stageBeforeHash;stageAfterHash=Hash $stage;
  buildRuntimeBeforeHash=$buildBeforeHash;buildRuntimeAfterHash=Hash $buildRuntime;
  sourceHashes=$sourceHashes;minuteTrigger='PT1M';backupTaskPrincipalPreserved=$true;previewState='preview';
  workerStartRequested=$true;immediateDatabaseBackup=$false}
$result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $evidence 'install-result.json') -Encoding UTF8
$result | ConvertTo-Json -Depth 5
