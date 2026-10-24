param(
 [Parameter(Mandatory=$true)][string]$ManifestFile,
 [Parameter(Mandatory=$true)][string]$ExpectedInstalledSha256,
 [string]$SourceRoot='D:/ForestFiles/ForestDeploy/source',
 [switch]$Apply
)
$ErrorActionPreference='Stop'
if($env:COMPUTERNAME -ne 'DESKTOP-R8QJCL9'){throw 'OPERATING_HOST_REQUIRED'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=New-Object Security.Principal.WindowsPrincipal($identity)
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'ADMIN_READONLY_PREFLIGHT_REQUIRED'}
$taskName='Forest-ServerControl-Worker'
$task=Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
if($task.State -ne 'Running'){throw 'SERVER_DAEMON_NOT_RUNNING'}
$node='C:/ForestServer/runtime/node-v24.21.0-win-x64/node.exe'
$target='C:/ForestDeploy/tools/server-control-worker.mjs'
$source=Join-Path $SourceRoot 'tools/server-control-worker.mjs'
$manifest=(Get-Content -LiteralPath $ManifestFile -Raw -Encoding UTF8|ConvertFrom-Json).files
$entry=@($manifest|Where-Object {$_.path -eq 'tools/server-control-worker.mjs'})
if($entry.Count -ne 1 -or -not(Test-Path -LiteralPath $source) -or -not(Test-Path -LiteralPath $target)){throw 'SERVER_UPDATE_SOURCE_MISSING'}
$newHash=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash
$oldHash=(Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash
if($oldHash -ine $ExpectedInstalledSha256){throw 'SERVER_INSTALLED_VERSION_CHANGED'}
if($newHash -ine $entry[0].sha256){throw 'SERVER_SOURCE_HASH_MISMATCH'}
if($task.Actions.Count -ne 1 -or [IO.Path]::GetFullPath([string]$task.Actions[0].Execute) -ine [IO.Path]::GetFullPath($node) -or
 [string]$task.Actions[0].Arguments -ine 'C:\ForestDeploy\tools\server-control-worker.mjs --daemon'){
 throw 'SERVER_TASK_NOT_OWNED'
}
$jobs='C:/ForestDeploy/state/server-control-jobs'
if(Test-Path -LiteralPath $jobs){
 if(@(Get-ChildItem -LiteralPath $jobs -Filter '*.request' -File).Count){throw 'SERVER_QUEUE_PENDING_REVIEW'}
 foreach($file in Get-ChildItem -LiteralPath $jobs -Filter '*.json' -File){
  try{$job=Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8|ConvertFrom-Json}catch{throw 'SERVER_QUEUE_PENDING_REVIEW'}
  if($job.status -in 'queued','validating','executing','checking'){throw 'SERVER_QUEUE_PENDING_REVIEW'}
 }
}
$gate='C:/ForestDeploy/state/database-operation-gate'
if(Test-Path -LiteralPath $gate){
 if(@(Get-ChildItem -LiteralPath $gate -File|Where-Object {$_.Name -match '^(deploy|backup|database|server)\.active$|^reservation\.mutex$'}).Count){throw 'OPERATION_GATE_BUSY_OR_REVIEW_REQUIRED'}
}
$plan=[ordered]@{status='PREFLIGHT_PASS';task=$taskName;oldSha256=$oldHash.ToLowerInvariant();newSha256=$newHash.ToLowerInvariant();apply=[bool]$Apply}
if(-not $Apply){$plan|ConvertTo-Json;exit 0}
$backup='C:/ForestDeploy/staging/server-controls/worker-backup-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+$PID+'.mjs'
if(Test-Path -LiteralPath $backup){throw 'SERVER_BACKUP_ALREADY_EXISTS'}
Copy-Item -LiteralPath $target -Destination $backup
if((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash -ine $oldHash){throw 'SERVER_BACKUP_HASH_MISMATCH'}
$replaced=$false
try{
 Stop-ScheduledTask -TaskName $taskName -ErrorAction Stop
 $deadline=(Get-Date).AddSeconds(20)
 do{Start-Sleep -Milliseconds 500;$state=(Get-ScheduledTask -TaskName $taskName).State}while($state -eq 'Running' -and (Get-Date) -lt $deadline)
 if($state -eq 'Running'){throw 'SERVER_DAEMON_STOP_TIMEOUT'}
 # Recheck work ownership after stopping, before replacing the executable.
 if(Test-Path -LiteralPath $gate){if(@(Get-ChildItem -LiteralPath $gate -File|Where-Object {$_.Name -match '^(deploy|backup|database|server)\.active$|^reservation\.mutex$'}).Count){throw 'OPERATION_GATE_BUSY_OR_REVIEW_REQUIRED'}}
 $replaced=$true
 Copy-Item -LiteralPath $source -Destination $target -Force
 if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ine $newHash){throw 'SERVER_INSTALLED_HASH_MISMATCH'}
 $startedAt=Get-Date
 Start-ScheduledTask -TaskName $taskName -ErrorAction Stop
 $snapshot='C:/ForestDeploy/state/server-control-status.json'
 $verified=$false;$deadline=(Get-Date).AddSeconds(70)
 while((Get-Date) -lt $deadline){
  Start-Sleep -Seconds 2
  try{$value=Get-Content -LiteralPath $snapshot -Raw -Encoding UTF8|ConvertFrom-Json}catch{continue}
  if($value.version -ne 1 -or [DateTime]::Parse($value.checkedAt) -lt $startedAt.ToUniversalTime().AddSeconds(-5)){continue}
  if(@($value.servers|Where-Object {$_.target -eq 'prod' -and $_.state -eq 'running'}).Count -ne 8 -or
   @($value.servers|Where-Object {$_.target -eq 'dev'}).Count -ne 7){continue}
  $verified=$true;break
 }
 if(-not $verified){throw 'SERVER_DAEMON_NOT_READY'}
 $plan.status='UPDATED_SNAPSHOT_VERIFIED'
}catch{
 $plan.status='FAILED_ROLLED_BACK';$plan.failureCode=if($_.Exception.Message -match '^[A-Z0-9_]+$'){$_.Exception.Message}else{'SERVER_UPDATE_FAILED'}
 Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
 if($replaced){Copy-Item -LiteralPath $backup -Destination $target -Force}
 Start-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
 if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ine $oldHash -or (Get-ScheduledTask -TaskName $taskName).State -ne 'Running'){
  $plan.status='ROLLBACK_REQUIRES_OPERATOR'
 }
 $failure='C:/ForestDeploy/staging/server-controls/update-failed-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+$PID+'.json'
 $plan|ConvertTo-Json|Set-Content -LiteralPath $failure -Encoding UTF8
 throw $plan.failureCode
}
$evidence='C:/ForestDeploy/staging/server-controls/update-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+$PID+'.json'
$plan|ConvertTo-Json|Set-Content -LiteralPath $evidence -Encoding UTF8
$plan|ConvertTo-Json
