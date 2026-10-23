# Reviewed installation candidate. Run once as administrator after inspecting the blocked-state evidence.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$sourceGuard = Join-Path $PSScriptRoot 'pdf-autostart.mjs'
$installedGuard = 'C:\ForestDeploy\tools\pdf-autostart.mjs'
$node = 'C:\ForestServer\runtime\node-v24.21.0-win-x64\node.exe'
$taskName = 'EduAI-PDF-Autostart'
$queueName = 'EduAI-PDF-Queue'
$evidence = Join-Path 'C:\ForestDeploy\state' ('pdf-autostart-install-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))

function Invoke-Guard([string]$script, [string]$mode) {
    $lines = & $node $script $mode
    if ($LASTEXITCODE -ne 0) { throw "Guard $mode failed" }
    return ($lines | Select-Object -Last 1 | ConvertFrom-Json)
}

if (-not (Test-Path -LiteralPath $sourceGuard -PathType Leaf) -or
    -not (Test-Path -LiteralPath $node -PathType Leaf)) { throw 'Candidate guard or pinned Node runtime missing' }
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    throw 'Autostart task already exists; inspect it instead of overwriting'
}
$queue = Get-ScheduledTask -TaskName $queueName -ErrorAction Stop
if ($queue.TaskPath -ne '\' -or $queue.State -ne 'Ready' -or
    $queue.Principal.LogonType -ne 'Interactive' -or $queue.Principal.RunLevel -ne 'Limited' -or
    $queue.Settings.MultipleInstances -ne 'IgnoreNew' -or $queue.Triggers.Count -ne 0) {
    throw 'Main queue task differs from reviewed contract'
}

# This real blocked-state check is required before registering any trigger.
$preflight = Invoke-Guard $sourceGuard '--check'
if ($preflight.state -ne 'STOPPED' -or $preflight.failure_code -ne 'PDF_QUESTION_BOUNDARY_AMBIGUOUS' -or
    $preflight.start_requested -ne $false) { throw 'Queue is no longer in the reviewed blocked state' }

New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$mainBefore = Join-Path $evidence 'queue-before.xml'
$mainAfter = Join-Path $evidence 'queue-after.xml'
Export-ScheduledTask -TaskName $queueName | Set-Content -LiteralPath $mainBefore -Encoding UTF8

New-Item -ItemType Directory -Path (Split-Path $installedGuard -Parent) -Force | Out-Null
if (Test-Path -LiteralPath $installedGuard -PathType Leaf) {
    if ((Get-FileHash -LiteralPath $sourceGuard -Algorithm SHA256).Hash -ne
        (Get-FileHash -LiteralPath $installedGuard -Algorithm SHA256).Hash) {
        throw 'Installed guard differs; manual review required'
    }
} else { Copy-Item -LiteralPath $sourceGuard -Destination $installedGuard }

# --start is safe only while the reviewed terminal result exists; assert it did not request the queue.
$blockedStart = Invoke-Guard $installedGuard '--start'
if ($blockedStart.state -ne 'STOPPED' -or $blockedStart.failure_code -ne 'PDF_QUESTION_BOUNDARY_AMBIGUOUS' -or
    $blockedStart.start_requested -ne $false) { throw 'Blocked-run start rejection failed; task not registered' }

$run = "& '$node' '$installedGuard' --start"
$encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($run))
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ("-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -EncodedCommand " + $encoded) -WorkingDirectory 'C:\ForestDeploy\tools'
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $queue.Principal.UserId
$trigger.Delay = 'PT2M'
$principal = New-ScheduledTaskPrincipal -UserId $queue.Principal.UserId -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -StartWhenAvailable

Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Guarded EduAI PDF queue resume after interactive logon' -ErrorAction Stop | Out-Null
Export-ScheduledTask -TaskName $queueName | Set-Content -LiteralPath $mainAfter -Encoding UTF8
Export-ScheduledTask -TaskName $taskName | Set-Content -LiteralPath (Join-Path $evidence 'autostart-after.xml') -Encoding UTF8
$sameQueue = (Get-FileHash -LiteralPath $mainBefore -Algorithm SHA256).Hash -eq (Get-FileHash -LiteralPath $mainAfter -Algorithm SHA256).Hash
$installedTask = Get-ScheduledTask -TaskName $taskName -ErrorAction Stop
$report = [ordered]@{
    checked_at_utc = (Get-Date).ToUniversalTime().ToString('o')
    main_task_unchanged = $sameQueue
    guard_sha256 = (Get-FileHash -LiteralPath $installedGuard -Algorithm SHA256).Hash
    blocked_start_rejected = $true
    autostart_task = $taskName
    principal = $installedTask.Principal.UserId
    logon_type = [string]$installedTask.Principal.LogonType
    run_level = [string]$installedTask.Principal.RunLevel
    trigger_delay = [string]$installedTask.Triggers[0].Delay
    status_file = 'C:\ForestDeploy\state\pdf-autostart-status.json'
}
$report | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $evidence 'result.json') -Encoding UTF8
if (-not $sameQueue -or $report.logon_type -ne 'Interactive' -or $report.run_level -ne 'Limited' -or
    $report.trigger_delay -ne 'PT2M') { throw "Installed task verification failed; evidence: $evidence" }
Write-Output ($report | ConvertTo-Json -Depth 3 -Compress)
