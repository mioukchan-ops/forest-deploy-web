# Installs only the reviewed deployment web/worker. Existing business tasks are preserved.
[CmdletBinding()]
param([switch]$Apply)
$ErrorActionPreference='Stop'
$root='C:\ForestServer'
$work='D:\ForestFiles\ForestDeploy\source'
$candidate='C:\ForestDeploy\staging\release-integration'
$state='C:\ForestDeploy\state\release-integration'
$hiddenLauncher='C:\ForestDevelopment\editor-setup\run-hidden.js'
if(-not(Test-Path -LiteralPath $hiddenLauncher -PathType Leaf)){throw 'HIDDEN_LAUNCHER_MISSING'}
trap {
 New-Item -ItemType Directory -Path $state -Force | Out-Null
 [pscustomobject]@{installed=$false;code=if($_.Exception.Message -match '^[A-Z_]+$'){$_.Exception.Message}else{'INSTALL_FAILED'};line=$_.InvocationInfo.ScriptLineNumber} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $state 'install-error.json') -Encoding UTF8
 exit 1
}
$identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
if($env:COMPUTERNAME -ne 'DESKTOP-R8QJCL9'){throw 'HOST_MISMATCH'}
$current=Join-Path $root 'scripts\deploy-release.ps1'
if((Get-FileHash -LiteralPath $current).Hash -ne (Get-FileHash -LiteralPath "$candidate\deploy-release.before.ps1").Hash){throw 'DEPLOYMENT_TOOL_CHANGED'}
if(-not(Test-Path -LiteralPath "$candidate\deploy-release.ps1")){throw 'REVIEWED_TOOL_MISSING'}
$registryFile=Join-Path $root 'config\projects.json'
$registryHash=(Get-FileHash -LiteralPath $registryFile).Hash
$projects=Get-Content -LiteralPath $registryFile -Raw -Encoding UTF8 | ConvertFrom-Json
if($projects | Where-Object {$_.id -eq 'forest-deploy-web' -or $_.port -eq 4630}){throw 'PROJECT_ALREADY_REGISTERED'}
if(Get-ScheduledTask -TaskName 'Forest-forest-deploy-web' -ErrorAction SilentlyContinue){throw 'WEB_TASK_ALREADY_EXISTS'}
if(Get-ScheduledTask -TaskName 'Forest-DeployWorker' -ErrorAction SilentlyContinue){throw 'WORKER_TASK_ALREADY_EXISTS'}
if(Get-NetTCPConnection -LocalPort 4630 -State Listen -ErrorAction SilentlyContinue){throw 'WEB_PORT_IN_USE'}
if(Test-Path -LiteralPath 'C:\ForestDeploy\config\projects.json'){throw 'WORKER_CONFIG_EXISTS_REVIEW_REQUIRED'}
if(-not $Apply){[pscustomobject]@{project='forest-deploy-web';port=4630;source=$work;webInitiallyDisabled=$true;workerInitiallyDisabled=$true;existingProjects=$projects.Count}|ConvertTo-Json;exit 0}
$admin=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if(-not $admin.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'ADMINISTRATOR_REQUIRED'}
New-Item -ItemType Directory -Path $state -Force | Out-Null
if(Test-Path -LiteralPath "$state\projects-before.json"){throw 'INSTALL_EVIDENCE_EXISTS_REVIEW_REQUIRED'}
Copy-Item -LiteralPath $registryFile -Destination "$state\projects-before.json"
Copy-Item -LiteralPath $current -Destination "$state\deploy-release-before.ps1"
Add-Type -AssemblyName System.Security
$secretFile=Join-Path $root 'secrets\deploy.dpapi'
if(Test-Path -LiteralPath $secretFile){throw 'DEPLOY_SECRET_EXISTS_REVIEW_REQUIRED'}
$random=New-Object byte[] 48
$rng=[Security.Cryptography.RandomNumberGenerator]::Create();$rng.GetBytes($random);$rng.Dispose()
$settings=@{FOREST_DEPLOY_RUN_TOKEN=[Convert]::ToBase64String($random);APP_ORIGIN='https://deploy.vast-forest.com'}
$bytes=[Text.Encoding]::UTF8.GetBytes(($settings|ConvertTo-Json -Compress))
try{[IO.File]::WriteAllBytes($secretFile,[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::LocalMachine))}finally{[Array]::Clear($bytes,0,$bytes.Length);[Array]::Clear($random,0,$random.Length);$settings=$null}
& icacls.exe $secretFile /inheritance:r /grant:r '*S-1-5-18:F' '*S-1-5-32-544:F' ($identity+':R') | Out-Null
if($LASTEXITCODE -ne 0){throw 'SECRET_ACL_FAILED'}
$tools=@('operating-release.mjs','build-worker.mjs','database-backup.mjs','database-backup-docker.mjs','file-backup.mjs')
foreach($name in $tools){
 $target=Join-Path 'C:\ForestDeploy\tools' $name
 if(Test-Path -LiteralPath $target){Copy-Item -LiteralPath $target -Destination (Join-Path $state ($name+'.before'))}
 Copy-Item -LiteralPath (Join-Path "$work\tools" $name) -Destination $target -Force
 if((Get-FileHash -LiteralPath (Join-Path "$work\tools" $name)).Hash -ne (Get-FileHash -LiteralPath $target).Hash){throw 'INSTALLED_TOOL_HASH_MISMATCH'}
}
# The build helper and its print adapter are generic packaging infrastructure; no business source is copied.
foreach($name in @('build-runtime.mjs','build-print-runtime.mjs')){Copy-Item -LiteralPath (Join-Path '\\192.168.0.2\ForestSource-edu-ai-admin-web\docs\server-deployment' $name) -Destination (Join-Path 'C:\ForestDeploy\tools' $name)}
Copy-Item -LiteralPath "$candidate\deploy-release.ps1" -Destination $current -Force
$entry=[pscustomobject]@{id='forest-deploy-web';directory='projects/forest-deploy-web';port=4630;task='Forest-forest-deploy-web';secretGroup='deploy';healthPath='/login';protectedPath='/api/projects';runtimeMode='standalone'}
$projects=@($projects)+@($entry)
$workerProjects=@()
$publicNames=@('NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_ANON_KEY','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','ADMIN_APP_URL','STUDENT_APP_URL','ACADEMY_APP_URL','PARENT_APP_URL','APP_ORIGIN')
foreach($project in $projects){
 $source='\\192.168.0.2\ForestSource-'+$project.id
 if(-not(Test-Path -LiteralPath (Join-Path $source 'package.json'))){continue}
 $cipher=[IO.File]::ReadAllBytes((Join-Path $root ('secrets/'+$project.secretGroup+'.dpapi')))
 $bytes=[Security.Cryptography.ProtectedData]::Unprotect($cipher,$null,[Security.Cryptography.DataProtectionScope]::LocalMachine)
 try{$values=[Text.Encoding]::UTF8.GetString($bytes)|ConvertFrom-Json}finally{[Array]::Clear($bytes,0,$bytes.Length)}
 $public=@{}
 foreach($property in $values.PSObject.Properties){if($property.Name -in $publicNames){$public[$property.Name]=[string]$property.Value}}
 $values=$null
 $workerProjects+=@{id=$project.id;source=$source;targets=@{prod=@{enabled=$true;activate=$true}};publicEnv=$public}
}
@{projects=$workerProjects}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath 'C:\ForestDeploy\config\projects.json' -Encoding UTF8
$webAction=New-ScheduledTaskAction -Execute 'powershell.exe' -Argument '-NoProfile -NonInteractive -WindowStyle Hidden -File C:\ForestServer\scripts\web-process.ps1 -Product forest-deploy-web' -WorkingDirectory $root
$webPrincipal=New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$trigger=New-ScheduledTaskTrigger -AtLogOn -User $identity
$trigger.Delay='PT1M'
$disabled=New-ScheduledTaskSettingsSet -Disable -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName $entry.task -Action $webAction -Principal $webPrincipal -Trigger $trigger -Settings $disabled | Out-Null
$workerAction=New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wscript.exe" -Argument ('//B //NoLogo //E:JScript "'+$hiddenLauncher+'" "C:\ForestServer\runtime\node-v24.21.0-win-x64\node.exe" "C:\ForestDeploy\tools\build-worker.mjs"') -WorkingDirectory 'C:\ForestDeploy\tools'
$workerPrincipal=New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Highest
Register-ScheduledTask -TaskName 'Forest-DeployWorker' -Action $workerAction -Principal $workerPrincipal -Trigger $trigger -Settings $disabled | Out-Null
$mutex=New-Object Threading.Mutex($false,'Global\ForestReleaseDeployment')
if(-not $mutex.WaitOne(0)){throw 'DEPLOYMENT_ALREADY_RUNNING'}
try{
 if((Get-FileHash -LiteralPath $registryFile).Hash -ne $registryHash){throw 'REGISTRY_CHANGED'}
 $tmp=$registryFile+'.deploy-web.tmp';$projects|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $tmp -Encoding UTF8
 [IO.File]::Replace($tmp,$registryFile,"$state\registry-replaced.json")
}finally{$mutex.ReleaseMutex();$mutex.Dispose()}
[pscustomobject]@{installed=$true;webTask=$entry.task;workerTask='Forest-DeployWorker';workerProjects=$workerProjects.Count;activationStarted=$false;originalRegistryHash=$registryHash}|ConvertTo-Json|Tee-Object -FilePath "$state\install-result.json"
