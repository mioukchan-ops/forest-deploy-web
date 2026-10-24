import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = 'C:/ForestServer';
const config = root + '/config/projects.json';
const powershell = 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const expected = Object.freeze({ vastForest: ['Forest-Vast',3500], 'vastForest-erp': ['Forest-vastForest-erp',3600],
  'dongMng-web': ['Forest-dongMng-web',3620], 'edu-ai-admin-web': ['Forest-EduAdmin',3100],
  'edu-ai-student-web': ['Forest-EduStudent',3200], 'edu-ai-academy-web': ['Forest-EduAcademy',3300],
  'edu-ai-parent-web': ['Forest-EduParent',3400], 'forest-deploy-web': ['Forest-forest-deploy-web',4630] });

export function registered(id, file = config) {
  const match = Object.hasOwn(expected,id) ? expected[id] : null;
  if (!match) throw Error('SERVER_UNKNOWN');
  const catalog = JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  if(!Array.isArray(catalog))throw Error('SERVER_CATALOG_MISMATCH');
  const rows = catalog.filter(row => row.id === id);
  if (rows.length !== 1 || rows[0].task !== match[0] || rows[0].port !== match[1] ||
    rows[0].runtimeMode !== 'standalone' || !/^releases\/[0-9]{8}-[0-9]{6}\/projects\/[A-Za-z0-9/_-]+$/.test(rows[0].directory))
    throw Error('SERVER_CATALOG_MISMATCH');
  const runtime = path.win32.resolve(root, rows[0].directory, 'server.js');
  if (!runtime.toLowerCase().startsWith('c:\\forestserver\\releases\\')) throw Error('SERVER_RUNTIME_INVALID');
  return { id, task: match[0], port: match[1], runtime, healthPath: rows[0].healthPath ?? '/' };
}
function command(script, timeout = 30000) {
  return new Promise((resolve,reject)=>{
    const child=spawn(powershell,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],
      {windowsHide:true,stdio:['ignore','pipe','ignore']});
    let output='',done=false;
    const finish=error=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(Error(error));else resolve(output.trim());};
    const timer=setTimeout(()=>{child.kill();finish('SERVER_COMMAND_TIMEOUT');},timeout);
    child.stdout.on('data',chunk=>{output+=chunk.toString('utf8');if(output.length>4096){child.kill();finish('SERVER_OUTPUT_INVALID');}});
    child.on('error',()=>finish('SERVER_COMMAND_FAILED'));
    child.on('close',code=>finish(code===0?null:'SERVER_COMMAND_FAILED'));
  });
}
function script(row, action) {
  const owner = `$ErrorActionPreference='Stop';$task=Get-ScheduledTask -TaskName '${row.task}' -ErrorAction Stop;`+
    `if($task.Actions.Count -ne 1 -or $task.Actions[0].Execute -notmatch 'powershell(\\.exe)?$' -or `+
    `!$task.Actions[0].Arguments.Trim().EndsWith('C:\\ForestServer\\scripts\\web-process.ps1 -Product ${row.id}',[StringComparison]::OrdinalIgnoreCase)){throw 'SERVER_TASK_NOT_OWNED'};`;
  const listener = `$listeners=@(Get-NetTCPConnection -State Listen -LocalPort ${row.port} -ErrorAction SilentlyContinue);`+
    `$owners=@($listeners|Select-Object -ExpandProperty OwningProcess -Unique);if($owners.Count -gt 1){throw 'SERVER_PORT_AMBIGUOUS'};`+
    `$pidValue=if($owners.Count){$owners[0]}else{0};`+
    `if($pidValue){$proc=Get-CimInstance Win32_Process -Filter ('ProcessId='+$pidValue);`+
    `if(!$proc -or $proc.Name -ne 'node.exe' -or !$proc.CommandLine.Replace('\\','/').Contains('${row.runtime.replaceAll('\\','/')}') -or `+
    `$proc.CommandLine -notmatch '--forest-port ${row.port}(\\s|$)'){throw 'SERVER_PORT_NOT_OWNED'}};`;
  if (action === 'status') return owner+listener+`[ordered]@{status='ok';taskState=[string]$task.State;listener=[bool]$pidValue}|ConvertTo-Json -Compress`;
  if (action === 'start') return owner+listener+`if($pidValue){throw 'SERVER_ALREADY_RUNNING'};Enable-ScheduledTask -TaskName '${row.task}'|Out-Null;Start-ScheduledTask -TaskName '${row.task}';'ok'`;
  if (action === 'stop' || action === 'restart') return owner+listener+
    `if(!$pidValue){throw 'SERVER_NOT_RUNNING'};Stop-ScheduledTask -TaskName '${row.task}';`+
    `for($n=0;$n -lt 80;$n++){`+
    `$current=@(Get-NetTCPConnection -State Listen -LocalPort ${row.port} -ErrorAction SilentlyContinue);`+
    `if(!$current.Count){break};`+
    `$owners=@($current|Select-Object -ExpandProperty OwningProcess -Unique);`+
    `if($owners.Count -ne 1 -or $owners[0] -ne $pidValue){throw 'SERVER_PORT_OWNER_CHANGED'};`+
    `Start-Sleep -Milliseconds 250};`+
    `$remaining=@(Get-NetTCPConnection -State Listen -LocalPort ${row.port} -ErrorAction SilentlyContinue);`+
    `if($remaining.Count){`+
    `$owners=@($remaining|Select-Object -ExpandProperty OwningProcess -Unique);`+
    `if($owners.Count -ne 1 -or $owners[0] -ne $pidValue){throw 'SERVER_PORT_OWNER_CHANGED'};`+
    `$proc=Get-CimInstance Win32_Process -Filter ('ProcessId='+$pidValue);`+
    `if(!$proc -or $proc.Name -ne 'node.exe' -or !$proc.CommandLine.Replace('\\','/').Contains('${row.runtime.replaceAll('\\','/')}') -or `+
    `$proc.CommandLine -notmatch '--forest-port ${row.port}(\\s|$)'){throw 'SERVER_PORT_NOT_OWNED'};`+
    `Stop-Process -Id $pidValue -Force -ErrorAction Stop};`+
    `for($n=0;$n -lt 20;$n++){if(!(Get-NetTCPConnection -State Listen -LocalPort ${row.port} -ErrorAction SilentlyContinue)){break};Start-Sleep -Milliseconds 250};`+
    `if(Get-NetTCPConnection -State Listen -LocalPort ${row.port} -ErrorAction SilentlyContinue){throw 'SERVER_STOP_TIMEOUT'};`+
    `if('${action}' -eq 'stop'){Disable-ScheduledTask -TaskName '${row.task}'|Out-Null}else{Enable-ScheduledTask -TaskName '${row.task}'|Out-Null;Start-ScheduledTask -TaskName '${row.task}'};'ok'`;
  throw Error('SERVER_ACTION_INVALID');
}
export async function operatingStatus(row) {
  const value=JSON.parse(await command(script(row,'status')));
  if(value.status==='ok'&&['Disabled','Ready'].includes(value.taskState)&&!value.listener)return 'stopped';
  if(value.status!=='ok'||value.taskState!=='Running'||!value.listener)return 'unknown';
  try{const response=await fetch(`http://127.0.0.1:${row.port}${row.healthPath}`,{redirect:'manual',signal:AbortSignal.timeout(2500)});
    return response.status>0&&response.status<500?'running':'unknown';}catch{return 'unknown';}
}
export async function controlOperating(row,action) {
  if(!['start','stop','restart'].includes(action))throw Error('SERVER_ACTION_INVALID');
  if(['forest-deploy-web','vastForest'].includes(row.id)&&action==='stop')throw Error(row.id==='forest-deploy-web'?'CONTROL_SITE_STOP_BLOCKED':'AUTH_WEB_STOP_BLOCKED');
  await command(script(row,action),60000);
  return {status:'ok'};
}
export async function waitOperating(row,expectedState) {
  const deadline=Date.now()+(expectedState==='running'?90000:25000);
  while(Date.now()<deadline){
    const state=await operatingStatus(row).catch(()=> 'unknown');
    if(state===expectedState){
      if(state==='stopped')return;
      try{const response=await fetch(`http://127.0.0.1:${row.port}${row.healthPath}`,{redirect:'manual',signal:AbortSignal.timeout(2500)});
        if(response.status>0&&response.status<500)return;}catch{/* Wait for verified service readiness. */}
    }
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw Error(expectedState==='running'?'SERVER_HEALTH_FAILED':'SERVER_STOP_UNVERIFIED');
}
