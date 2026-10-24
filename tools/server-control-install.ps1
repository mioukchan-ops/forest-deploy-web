param(
 [string]$SourceRoot='D:/ForestFiles/ForestDeploy/source',
 [Parameter(Mandatory=$true)][string]$ManifestFile,
 [switch]$Apply
)
$ErrorActionPreference='Stop'
$expectedHost='DESKTOP-R8QJCL9'
$taskName='Forest-ServerControl-Worker'
$destination='C:/ForestDeploy/tools'
$node='C:/ForestServer/runtime/node-v24.21.0-win-x64/node.exe'
$registry='C:/ForestServer/config/projects.json'
$expected=@{
 'vastForest'=@('Forest-Vast',3500)
 'vastForest-erp'=@('Forest-vastForest-erp',3600)
 'dongMng-web'=@('Forest-dongMng-web',3620)
 'edu-ai-admin-web'=@('Forest-EduAdmin',3100)
 'edu-ai-student-web'=@('Forest-EduStudent',3200)
 'edu-ai-academy-web'=@('Forest-EduAcademy',3300)
 'edu-ai-parent-web'=@('Forest-EduParent',3400)
 'forest-deploy-web'=@('Forest-forest-deploy-web',4630)
}
if($env:COMPUTERNAME -ne $expectedHost){throw 'OPERATING_HOST_REQUIRED'}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=New-Object Security.Principal.WindowsPrincipal($identity)
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'ADMIN_READONLY_PREFLIGHT_REQUIRED'}
if(Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue){throw 'SERVER_CONTROL_TASK_ALREADY_EXISTS'}
if(-not(Test-Path -LiteralPath $node)){throw 'NODE_RUNTIME_MISSING'}
$rows=Get-Content -LiteralPath $registry -Raw -Encoding UTF8 | ConvertFrom-Json
if(@($rows).Count -ne 8){throw 'SERVER_CATALOG_COUNT_CHANGED'}
$checks=foreach($id in @('vastForest','vastForest-erp','dongMng-web','edu-ai-admin-web','edu-ai-student-web','edu-ai-academy-web','edu-ai-parent-web','forest-deploy-web')){
 $match=@($rows|Where-Object {$_.id -eq $id})
 if($match.Count -ne 1){throw 'SERVER_CATALOG_ID_MISMATCH'}
 $row=$match[0];$taskId=[string]$expected[$id][0];$port=[int]$expected[$id][1]
 if($row.task -ne $taskId -or $row.port -ne $port -or $row.runtimeMode -ne 'standalone' -or [string]$row.directory -notmatch '^releases/[0-9]{8}-[0-9]{6}/projects/[A-Za-z0-9/_-]+$'){throw 'SERVER_CATALOG_MISMATCH'}
 $task=Get-ScheduledTask -TaskName $taskId -ErrorAction Stop
 $suffix='C:\ForestServer\scripts\web-process.ps1 -Product '+$id
 if($task.Actions.Count -ne 1 -or [IO.Path]::GetFileName([string]$task.Actions[0].Execute) -ine 'powershell.exe' -or
  -not([string]$task.Actions[0].Arguments).Trim().EndsWith($suffix,[StringComparison]::OrdinalIgnoreCase)){throw 'SERVER_TASK_NOT_OWNED'}
 $listeners=@(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
 $owners=@($listeners|Select-Object -ExpandProperty OwningProcess -Unique)
 if($owners.Count -ne 1){throw 'SERVER_PORT_OWNER_UNKNOWN'}
 $proc=Get-CimInstance Win32_Process -Filter ('ProcessId='+$owners[0]) -ErrorAction Stop
 $relative=[string]$row.directory;$runtime=([IO.Path]::GetFullPath((Join-Path 'C:/ForestServer' ($relative+'/server.js')))).Replace('\','/')
 if($proc.Name -ine 'node.exe' -or -not([string]$proc.CommandLine).Replace('\','/').Contains($runtime) -or
  [string]$proc.CommandLine -notmatch ('--forest-port '+$port+'(?:\s|$)')){throw 'SERVER_RUNTIME_OWNER_MISMATCH'}
 [pscustomobject]@{id=$id;task=$taskId;taskPath=$task.TaskPath;port=$port;ownerPid=[int]$owners[0];actionVerified=$true;runtimeVerified=$true}
}
$files=@('tools/server-control-worker.mjs','tools/server-control-operating.mjs','tools/database-operation-gate.mjs')
$manifest=(Get-Content -LiteralPath $ManifestFile -Raw -Encoding UTF8 | ConvertFrom-Json).files
foreach($relative in $files){
 $source=Join-Path $SourceRoot $relative
 $entry=@($manifest|Where-Object {$_.path -eq $relative})
 if($entry.Count -ne 1 -or -not(Test-Path -LiteralPath $source) -or (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ine $entry[0].sha256){throw 'SERVER_SOURCE_HASH_MISMATCH'}
}
$jobsFolder='C:/ForestDeploy/state/server-control-jobs'
if(Test-Path -LiteralPath $jobsFolder){
 if(@(Get-ChildItem -LiteralPath $jobsFolder -Filter '*.request' -File).Count){throw 'SERVER_QUEUE_PENDING_REVIEW'}
 foreach($file in Get-ChildItem -LiteralPath $jobsFolder -Filter '*.json' -File){
  try{$queued=Get-Content -LiteralPath $file.FullName -Raw -Encoding UTF8|ConvertFrom-Json}catch{throw 'SERVER_QUEUE_PENDING_REVIEW'}
  if($queued.status -in 'queued','validating','executing','checking'){throw 'SERVER_QUEUE_PENDING_REVIEW'}
 }
}
$plan=[ordered]@{status='PREFLIGHT_PASS';host=$expectedHost;principalSid=$identity.User.Value;principalRunLevel='Highest';logonType='S4U';task=$taskName;files=$files;servers=$checks;apply=[bool]$Apply}
if(-not $Apply){$plan|ConvertTo-Json -Depth 6;exit 0}
$copied=@()
$createdTask=$false
try{
 New-Item -ItemType Directory -Path $destination -Force|Out-Null
 foreach($relative in $files){$file=[IO.Path]::GetFileName($relative);$source=Join-Path $SourceRoot $relative;$target=Join-Path $destination $file
  if(Test-Path -LiteralPath $target){$old=Get-FileHash -LiteralPath $target -Algorithm SHA256
   if($old.Hash -ne (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash){throw 'SERVER_TOOL_ALREADY_EXISTS_DIFFERENT'}}
  else{Copy-Item -LiteralPath $source -Destination $target;$copied+=,$target}
 }
 foreach($relative in $files){$target=Join-Path $destination ([IO.Path]::GetFileName($relative));$entry=@($manifest|Where-Object {$_.path -eq $relative})[0]
  if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ine $entry.sha256){throw 'SERVER_INSTALLED_HASH_MISMATCH'}}
 New-Item -ItemType Directory -Path $jobsFolder -Force|Out-Null
 $action=New-ScheduledTaskAction -Execute $node -Argument 'C:\ForestDeploy\tools\server-control-worker.mjs --daemon' -WorkingDirectory $destination
 $trigger=New-ScheduledTaskTrigger -AtStartup
 $principalTask=New-ScheduledTaskPrincipal -UserId $identity.User.Value -LogonType S4U -RunLevel Highest
 $settings=New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -StartWhenAvailable
 Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principalTask -Settings $settings -Description 'Forest registered web server control; fixed queue only'|Out-Null
 $createdTask=$true
 $startedAt=Get-Date
 Start-ScheduledTask -TaskName $taskName -ErrorAction Stop
 $deadline=(Get-Date).AddSeconds(90)
 $snapshotFile='C:/ForestDeploy/state/server-control-status.json'
 $verified=$false
 while((Get-Date) -lt $deadline){
  Start-Sleep -Seconds 2
  if(-not(Test-Path -LiteralPath $snapshotFile)){continue}
  try{$snapshot=Get-Content -LiteralPath $snapshotFile -Raw -Encoding UTF8|ConvertFrom-Json}catch{continue}
  if($snapshot.version -ne 1 -or [DateTime]::Parse($snapshot.checkedAt) -lt $startedAt.ToUniversalTime().AddSeconds(-5)){continue}
  $prod=@($snapshot.servers|Where-Object {$_.target -eq 'prod'})
  if($prod.Count -ne 8 -or @($prod|Where-Object {$_.state -ne 'running'}).Count){continue}
  $ids=@($prod|ForEach-Object {$_.id}|Sort-Object)
  if((Compare-Object $ids @($expected.Keys|Sort-Object)).Count){continue}
  $verified=$true;break
 }
 if(-not $verified){throw 'SERVER_DAEMON_NOT_READY'}
 $plan.status='STARTED_SNAPSHOT_VERIFIED'
}catch{
 $plan.status='FAILED_ROLLED_BACK';$plan.failureCode=if($_.Exception.Message -match '^[A-Z0-9_]+$'){$_.Exception.Message}else{'INSTALL_FAILED'}
 if($createdTask){Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue;Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue}
 foreach($file in $copied){if([IO.Path]::GetFullPath($file).StartsWith([IO.Path]::GetFullPath($destination)+'\',[StringComparison]::OrdinalIgnoreCase)){Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue}}
 $evidence='C:/ForestDeploy/staging/server-control/install-failed-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+$PID+'.json'
 if(-not(Test-Path -LiteralPath $evidence)){$plan|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $evidence -Encoding UTF8}
 throw $plan.failureCode
}
$target='C:/ForestDeploy/staging/server-control/install-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+$PID+'.json'
if(Test-Path -LiteralPath $target){throw 'INSTALL_EVIDENCE_ALREADY_EXISTS'}
$plan|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $target -Encoding UTF8
$plan|ConvertTo-Json -Depth 6
