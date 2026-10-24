# Run only on the development PC, after the receiver has been reviewed and copied.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference='Stop'
if ($env:COMPUTERNAME -ne 'DESKTOP-67ORG8L') { throw 'DEVELOPMENT_HOST_REQUIRED' }
$root='D:\ForestDeploy\deployed'
$receiver=Join-Path $root 'tools\development-receiver.mjs'
$node='D:\ForestDeploy\runtime\node-v24.21.0-win-x64\node.exe'
$projects=[ordered]@{vastForest=4700;'vastForest-erp'=4710;'dongMng-web'=4720;'edu-ai-admin-web'=4730;'edu-ai-student-web'=4731;'edu-ai-academy-web'=4732;'edu-ai-parent-web'=4733}
if (-not (Test-Path -LiteralPath $receiver -PathType Leaf) -or -not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'DEVELOPMENT_TOOLS_REQUIRED' }
if ((Resolve-Path -LiteralPath $root).Path.TrimEnd('\') -ne $root -or (Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'DEVELOPMENT_ROOT_INVALID' }
& $node --check $receiver
if ($LASTEXITCODE -ne 0) { throw 'DEVELOPMENT_RECEIVER_INVALID' }
foreach ($id in $projects.Keys) {
  $task=Get-ScheduledTask -TaskName "Forest-DevRuntime-$id" -ErrorAction SilentlyContinue
  if ($task -and ($task.Actions.Count -ne 1 -or $task.Actions[0].Execute -ne $node -or $task.Actions[0].Arguments -ne "$receiver serve $id" -or $task.Actions[0].WorkingDirectory -ne $root)) { throw 'DEVELOPMENT_TASK_NOT_OWNED' }
  if (-not $task -and (Get-NetTCPConnection -State Listen -LocalPort $projects[$id] -ErrorAction SilentlyContinue)) { throw 'DEVELOPMENT_PORT_IN_USE' }
}
if (-not $Apply) { [pscustomobject]@{apply=$false;host=$env:COMPUTERNAME;projects=@($projects.Keys);receiverHash=(Get-FileHash -LiteralPath $receiver -Algorithm SHA256).Hash;runAtBoot=$true;runtimeStarted=$false} | ConvertTo-Json -Depth 3; return }
$admin=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'ADMINISTRATOR_REQUIRED' }
# 개발 웹만 운영 PC의 터널에서 접근한다. DB 포트는 공개하지 않는다.
$firewallName='Forest-Development-Web-OperatingPC'
$firewall=Get-NetFirewallRule -Name $firewallName -ErrorAction SilentlyContinue
$ports=@($projects.Values | ForEach-Object { [string]$_ })
if ($firewall) {
  Set-NetFirewallRule -Name $firewallName -Enabled True -Direction Inbound -Action Allow -Profile Any -Protocol TCP -LocalAddress '192.168.0.2' -RemoteAddress '192.168.0.11' -LocalPort $ports -Program $node | Out-Null
} else {
  New-NetFirewallRule -Name $firewallName -DisplayName 'Forest development web from operating PC only' -Enabled True -Direction Inbound -Action Allow -Profile Any -Protocol TCP -LocalAddress '192.168.0.2' -RemoteAddress '192.168.0.11' -LocalPort $ports -Program $node | Out-Null
}
$evidence=Join-Path $root ('installation\'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal=New-ScheduledTaskPrincipal -UserId $identity -LogonType S4U -RunLevel Highest
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$triggers=@((New-ScheduledTaskTrigger -AtStartup),(New-ScheduledTaskTrigger -AtLogOn -User $identity))
foreach ($id in $projects.Keys) {
  $name="Forest-DevRuntime-$id"
  $existing=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
  if ($existing) { continue }
  $action=New-ScheduledTaskAction -Execute $node -Argument "$receiver serve $id" -WorkingDirectory $root
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $triggers -Principal $principal -Settings $settings -Description 'Run the verified development release built on the operating PC.' | Out-Null
  Export-ScheduledTask -TaskName $name | Set-Content -LiteralPath (Join-Path $evidence ($name+'.xml')) -Encoding UTF8
}
$summary=@(foreach ($id in $projects.Keys) { $task=Get-ScheduledTask -TaskName "Forest-DevRuntime-$id"; [pscustomobject]@{project=$id;port=$projects[$id];state=[string]$task.State;principal=$task.Principal.UserId;logon=[string]$task.Principal.LogonType;triggerCount=$task.Triggers.Count} })
$result=[ordered]@{installed=$true;evidence=$evidence;tasks=$summary;existingSourceUntouched=$true;runtimeStarted=$false}
$result | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $evidence 'result.json') -Encoding UTF8
$result | ConvertTo-Json -Depth 4
