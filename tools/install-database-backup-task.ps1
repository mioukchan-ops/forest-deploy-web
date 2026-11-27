# Installs the production-only backup task after the protected config and runner are placed on this PC.
[CmdletBinding(SupportsShouldProcess=$true)]
param(
  [Parameter(Mandatory=$true)][string]$ConfigPath,
  [string]$ToolPath = (Join-Path $PSScriptRoot 'database-backup.mjs'),
  [string]$NodePath = 'C:/ForestServer/runtime/node-v24.21.0-win-x64/node.exe',
  [string]$TaskName = 'Forest-Production-DatabaseBackup',
  [switch]$InteractiveSession
)
$ErrorActionPreference = 'Stop'
if ([TimeZoneInfo]::Local.Id -ne 'Korea Standard Time') { throw 'KST_TIME_ZONE_REQUIRED' }
if ($env:COMPUTERNAME -ne 'DESKTOP-R8QJCL9') { throw 'OPERATING_HOST_REQUIRED' }
if ($TaskName -notmatch '^Forest-[A-Za-z0-9-]+$') { throw 'TASK_NAME_INVALID' }

function Require-LocalFile([string]$Value, [string]$Label) {
  if ($Value -match '["\r\n]' -or -not [IO.Path]::IsPathRooted($Value)) { throw ($Label + '_INVALID') }
  $resolved = (Resolve-Path -LiteralPath $Value).ProviderPath
  if (-not (Test-Path -LiteralPath $resolved -PathType Leaf)) { throw ($Label + '_MISSING') }
  $drive = Get-PSDrive -Name ([IO.Path]::GetPathRoot($resolved).Substring(0,1)) -PSProvider FileSystem
  if ($drive.DisplayRoot) { throw ($Label + '_NETWORK_SOURCE_REJECTED') }
  return $resolved
}

$config = Require-LocalFile $ConfigPath 'CONFIG'
$tool = Require-LocalFile $ToolPath 'TOOL'
$node = Require-LocalFile $NodePath 'NODE'
$hiddenLauncher = Require-LocalFile 'C:\ForestDevelopment\editor-setup\run-hidden.js' 'HIDDEN_LAUNCHER'
$safe = Get-Content -LiteralPath $config -Raw -Encoding UTF8 | ConvertFrom-Json
if ($safe.scope -ne 'production') { throw 'PRODUCTION_SCOPE_REQUIRED' }
$expectedBackupRoot = 'D:\' + [string][char]0xC6B4 + [char]0xC601 + ' ' + [char]0xBC31 + [char]0xC5C5
if ([IO.Path]::GetFullPath($safe.backupRoot).TrimEnd('\') -ine $expectedBackupRoot) { throw 'BACKUP_ROOT_MISMATCH' }
if ($safe.statusRoot -ne 'C:/ForestDeploy/state/database-backups') { throw 'STATUS_ROOT_MISMATCH' }

$validation = & $node $tool --config $config --validate
if ($LASTEXITCODE -ne 0) { throw 'BACKUP_CONFIG_INVALID' }
$validated = $validation | ConvertFrom-Json
if ($validated.valid -ne $true -or $validated.scope -ne 'production' -or @($validated.projects).Count -eq 0) { throw 'BACKUP_CONFIG_INVALID' }
if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) { throw 'TASK_ALREADY_EXISTS' }

# Password-logon tasks can access local D: backups while the user is signed out.
# The action carries only local file paths; the password is supplied to Task Scheduler, never to Node argv.
$arguments = '"' + $tool + '" --config "' + $config + '" --all --trigger scheduled'
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wscript.exe" -Argument ('//B //NoLogo //E:JScript "' + $hiddenLauncher + '" "' + $node + '" ' + $arguments)
$trigger = New-ScheduledTaskTrigger -Daily -At '03:00'
$settings = New-ScheduledTaskSettingsSet -Hidden -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 8)
$account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
if ($PSCmdlet.ShouldProcess($TaskName, 'Register daily 03:00 KST production DB backup under current Windows account')) {
  if ($InteractiveSession) {
    # This server already logs this account in at boot; WSL uses that user's distribution.
    $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Production DB backups at 03:00 KST while the operating account is logged in' | Out-Null
    Write-Output ('REGISTERED ' + $TaskName + ' daily 03:00 Korea Standard Time; interactive operating account')
    return
  }
  $secure = Read-Host ('Windows password for ' + $account) -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    try { Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -User $account -Password $password -Description 'Production database backups to local operating-PC disk' | Out-Null }
    finally { $password = $null }
  } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  Write-Output ('REGISTERED ' + $TaskName + ' daily 03:00 Korea Standard Time')
}
