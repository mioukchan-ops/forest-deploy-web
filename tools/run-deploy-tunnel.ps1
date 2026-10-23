$ErrorActionPreference='Stop'
$exe='C:\ForestServer\runtime\cloudflared-2026.9.1\cloudflared.exe'
$config='C:\ForestDeploy\config\deploy-tunnel.yml'
while($true){
 $out='C:\ForestDeploy\state\deploy-tunnel.log';$err='C:\ForestDeploy\state\deploy-tunnel-error.log'
 foreach($log in @($out,$err)){if(Test-Path -LiteralPath $log){Move-Item -LiteralPath $log -Destination ($log+'.previous') -Force}}
 $child=Start-Process -FilePath $exe -ArgumentList 'tunnel','--config',$config,'run' -WindowStyle Hidden -RedirectStandardOutput $out -RedirectStandardError $err -PassThru
 $child.WaitForExit()
 Start-Sleep -Seconds 5
}
