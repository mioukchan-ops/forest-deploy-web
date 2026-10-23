# AI entrypoint: decrypt the operating credential only into the child process environment.
param([Parameter(ValueFromRemainingArguments=$true)][string[]]$CommandArguments)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$file='C:\ForestServer\secrets\deploy.dpapi'
$bytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,[Security.Cryptography.DataProtectionScope]::LocalMachine)
try{$settings=[Text.Encoding]::UTF8.GetString($bytes)|ConvertFrom-Json}finally{[Array]::Clear($bytes,0,$bytes.Length)}
try{
 $env:FOREST_DEPLOY_RUN_TOKEN=[string]$settings.FOREST_DEPLOY_RUN_TOKEN
 & 'C:\ForestServer\runtime\node-v24.21.0-win-x64\node.exe' (Join-Path $PSScriptRoot 'deployctl.mjs') @CommandArguments
 $result=$LASTEXITCODE
}finally{Remove-Item Env:\FOREST_DEPLOY_RUN_TOKEN -ErrorAction SilentlyContinue;$settings=$null}
exit $result
