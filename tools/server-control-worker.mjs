import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reserveOperation } from './database-operation-gate.mjs';
import { developmentFailureReason } from './database-control-worker.mjs';
import { registered, operatingStatus, controlOperating, waitOperating } from './server-control-operating.mjs';

const root='C:/ForestDeploy';
const folder=root+'/state/server-control-jobs';
const gateRoot=root+'/state/database-operation-gate';
const idPattern=/^[0-9a-f-]{36}$/;
const snapshotFile=root+'/state/server-control-status.json';
const ssh='C:/Program Files/OpenSSH/ssh.exe';
const devNode='D:/ForestDeploy/runtime/node-v24.21.0-win-x64/node.exe';
const devTool='D:/ForestDeploy/deployed/database-control-development.mjs';
const devIds=new Set(['vastForest','vastForest-erp','dongMng-web','edu-ai-admin-web','edu-ai-student-web','edu-ai-academy-web','edu-ai-parent-web']);

export function validateJob(job) {
  if(!job||!idPattern.test(job.id)||!['dev','prod'].includes(job.target)||!['start','stop','restart'].includes(job.action)||
    !['web','ai'].includes(job.requestSource)||job.status!=='queued'||typeof job.serverId!=='string')throw Error('JOB_INVALID');
  if(job.target==='dev'&&!devIds.has(job.serverId))throw Error('SERVER_UNKNOWN');
  const row=registered(job.serverId);
  if(job.target==='prod'&&job.action==='stop'&&['forest-deploy-web','vastForest'].includes(job.serverId))
    throw Error(job.serverId==='forest-deploy-web'?'CONTROL_SITE_STOP_BLOCKED':'AUTH_WEB_STOP_BLOCKED');
  return row;
}
function atomic(file,job) {const temporary=file+'.'+process.pid+'.tmp';fs.writeFileSync(temporary,JSON.stringify(job));fs.renameSync(temporary,file);}
function update(file,job,status,progressPercent,reason) {
  const progressStage=['failed','blocked_configuration'].includes(status)
    ?(['validating','executing','checking'].includes(job.progressStage)?job.progressStage:'validating')
    :status;
  const next={...job,status,progressStage,progressPercent,updatedAt:new Date().toISOString()};
  if(status==='validating')next.startedAt=next.updatedAt;
  if(['succeeded','failed','blocked_configuration'].includes(status))next.finishedAt=next.updatedAt;
  if(reason)next.reason=reason;
  atomic(file,next);return next;
}
function remote(id,operation) {
  return new Promise((resolve,reject)=>{
    const child=spawn(ssh,['forest-development-history',devNode,devTool,`web-${operation}`,id],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    let output='',done=false;
    const finish=error=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(Error(error));else resolve(output.trim());};
    const timer=setTimeout(()=>{child.kill();finish('DEV_SERVER_TIMEOUT');},operation==='status'?20000:120000);
    child.stdout.on('data',chunk=>{output+=chunk.toString('utf8');if(output.length>4096){child.kill();finish('DEV_SERVER_OUTPUT_INVALID');}});
    child.on('error',()=>finish('DEV_SERVER_UNAVAILABLE'));
    child.on('close',code=>finish(code===0?null:developmentFailureReason(output,'DEV_SERVER_COMMAND_FAILED')));
  });
}
function remoteAll() {
  return new Promise((resolve,reject)=>{
    const child=spawn(ssh,['forest-development-history',devNode,devTool,'web-status-all'],{windowsHide:true,stdio:['ignore','pipe','ignore']});
    let output='',done=false;
    const finish=error=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(Error(error));else resolve(output.trim());};
    const timer=setTimeout(()=>{child.kill();finish('DEV_SERVER_TIMEOUT');},20000);
    child.stdout.on('data',chunk=>{output+=chunk.toString('utf8');if(output.length>4096){child.kill();finish('DEV_SERVER_OUTPUT_INVALID');}});
    child.on('error',()=>finish('DEV_SERVER_UNAVAILABLE'));
    child.on('close',code=>finish(code===0?null:developmentFailureReason(output,'DEV_SERVER_COMMAND_FAILED')));
  });
}
export async function execute(job,{development=remote,operate=controlOperating,status=operatingStatus,wait=waitOperating,onStage=()=>{}}={}) {
  const row=validateJob(job);
  const expected=job.action==='stop'?'stopped':'running';
  onStage('validating',10);
  const before=job.target==='dev'?JSON.parse(await development(job.serverId,'status')).state:await status(row);
  if(!['running','stopped'].includes(before))throw Error('SERVER_STATUS_UNAVAILABLE');
  if(job.action==='start'&&before!=='stopped'||job.action!=='start'&&before!=='running')throw Error('SERVER_STATE_CONFLICT');
  onStage('executing',35);
  try{
    if(job.target==='dev'){
      const result=JSON.parse(await development(job.serverId,job.action));
      if(result.status!=='ok'||result.state!==expected)throw Error('DEV_SERVER_CONTROL_FAILED');
    }else await operate(row,job.action);
    onStage('checking',75);
    if(job.target==='dev'){
      const after=JSON.parse(await development(job.serverId,'status'));
      if(after.status!=='ok'||after.state!==expected)throw Error('DEV_SERVER_HEALTH_FAILED');
    }else await wait(row,expected);
  }catch(error){
    if(job.target!=='prod'||job.action!=='restart')throw error;
    try{
      const current=await status(row);
      if(current==='stopped')await operate(row,'start');
      else if(current!=='running')throw Error('SERVER_RECOVERY_REQUIRES_OPERATOR');
      await wait(row,'running');
      throw Error('SERVER_RESTART_RECOVERED_AFTER_FAILURE');
    }catch(recovery){
      if(recovery?.message==='SERVER_RESTART_RECOVERED_AFTER_FAILURE')throw recovery;
      throw Error('SERVER_RECOVERY_REQUIRES_OPERATOR');
    }
  }
  onStage('succeeded',100);
}
export async function run(id,{jobsFolder=folder,reserve=reserveOperation,operation=execute}={}) {
  if(!idPattern.test(id))throw Error('JOB_ID_INVALID');
  const file=path.join(jobsFolder,id+'.json');
  let job=JSON.parse(fs.readFileSync(file,'utf8'));
  try{validateJob(job);}catch(error){
    const reason=/^[A-Z0-9_]+$/.test(error?.message??'')?error.message:'JOB_INVALID';
    update(file,job,'blocked_configuration',0,reason);return {status:'blocked_configuration',reason};
  }
  let lock;
  try{lock=reserve('server',gateRoot,{id:job.id});}
  catch{update(file,job,'failed',0,'SERVER_GATE_UNAVAILABLE');return {status:'failed',reason:'SERVER_GATE_UNAVAILABLE'};}
  if(!lock){update(file,job,'failed',0,'SERVER_OPERATION_BUSY');return {status:'failed',reason:'SERVER_OPERATION_BUSY'};}
  try{
    await operation(job,{onStage:(status,percent)=>{job=update(file,job,status,percent);}});
    return {status:'succeeded'};
  }catch(error){
    const reason=/^[A-Z0-9_]+$/.test(error?.message??'')?error.message:'SERVER_CONTROL_FAILED';
    update(file,job,'failed',Math.min(99,job.progressPercent??0),reason);
    return {status:'failed',reason};
  }finally{lock.release();}
}
export function recoverInterrupted({jobsFolder=folder,operationGate=gateRoot}={}) {
  for(const kind of ['deploy','backup','database','server']){
    const file=path.join(operationGate,`${kind}.active`);
    if(!fs.existsSync(file))continue;
    let owner;try{owner=JSON.parse(fs.readFileSync(file,'utf8'));}catch{throw Error('OPERATION_GATE_REVIEW_REQUIRED');}
    if(!Number.isInteger(owner.pid)||owner.pid<=0)throw Error('OPERATION_GATE_REVIEW_REQUIRED');
    try{process.kill(owner.pid,0);return 0;}catch(error){if(error.code!=='ESRCH')return 0;}
  }
  let count=0;
  if(!fs.existsSync(jobsFolder))return count;
  for(const name of fs.readdirSync(jobsFolder).filter(name=>idPattern.test(name.slice(0,-5))&&name.endsWith('.json'))){
    const file=path.join(jobsFolder,name);
    let job;try{job=JSON.parse(fs.readFileSync(file,'utf8'));}catch{continue;}
    if(!['validating','executing','checking'].includes(job.status))continue;
    update(file,job,'failed',Math.min(99,job.progressPercent??0),'SERVER_WORKER_INTERRUPTED');
    const marker=path.join(jobsFolder,`${job.target}-${job.serverId}.request`);
    try{if(fs.readFileSync(marker,'utf8')===job.id)fs.unlinkSync(marker);}catch{/* An unexpected marker needs operator review. */}
    count++;
  }
  return count;
}
export async function snapshot({productionStatus=operatingStatus,developmentStatus=remoteAll,outputFile=snapshotFile}={}) {
  const ids=['vastForest','vastForest-erp','dongMng-web','edu-ai-admin-web','edu-ai-student-web','edu-ai-academy-web','edu-ai-parent-web','forest-deploy-web'];
  const limited=async(list,fn)=>{const result=[];for(let n=0;n<list.length;n+=2)result.push(...await Promise.all(list.slice(n,n+2).map(fn)));return result;};
  const [production,development]=await Promise.all([
    limited(ids,async id=>{try{const state=await productionStatus(registered(id));return {target:'prod',id,state};}catch{return {target:'prod',id,state:'unknown'};}}),
    (async()=>{let result;try{result=JSON.parse(await developmentStatus());}catch{return ids.filter(id=>devIds.has(id)).map(id=>({target:'dev',id,state:'unavailable'}));}
      return ids.filter(id=>devIds.has(id)).map(id=>{const matches=result?.status==='ok'&&Array.isArray(result.servers)?result.servers.filter(server=>server.id===id):[];
        const state=matches.length===1&&['running','stopped','unknown','unavailable'].includes(matches[0].state)?matches[0].state:'unavailable';
        const reason=typeof matches[0]?.reason==='string'&&/^[A-Z0-9_]{3,80}$/.test(matches[0].reason)?matches[0].reason:null;
        return {target:'dev',id,state,...(reason?{reason}:{})};});})(),
  ]);
  const servers=[...production,...development];
  const temporary=outputFile+'.'+process.pid+'.tmp';
  fs.writeFileSync(temporary,JSON.stringify({version:1,checkedAt:new Date().toISOString(),servers}));fs.renameSync(temporary,outputFile);
}
export async function daemon({intervalMs=5000,refreshMs=20000}={}) {
  const rootDrive=path.win32.parse(process.env.SystemRoot??'').root;
  if(rootDrive.toUpperCase()!=='C:\\')throw Error('OPERATING_HOST_REQUIRED');
  fs.mkdirSync(folder,{recursive:true});
  recoverInterrupted();
  let processing=false,snapshotting=false,lastSnapshot=0;
  const tick=async()=>{
    if(!snapshotting&&Date.now()-lastSnapshot>=refreshMs){snapshotting=true;lastSnapshot=Date.now();
      void snapshot().catch(()=>{}).finally(()=>{snapshotting=false;});}
    if(processing)return;
    const queued=fs.readdirSync(folder).filter(name=>idPattern.test(name.slice(0,-5))&&name.endsWith('.json')).flatMap(name=>{
      try{const job=JSON.parse(fs.readFileSync(path.join(folder,name),'utf8'));return job.status==='queued'?[job]:[];}catch{return [];} }).sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt)))[0];
    if(!queued)return;
    processing=true;
    void run(queued.id).catch(()=>{}).finally(()=>{
      const marker=path.join(folder,`${queued.target}-${queued.serverId}.request`);
      try{if(fs.readFileSync(marker,'utf8')===queued.id)fs.unlinkSync(marker);}catch{/* Keep unexpected reservation for operator review. */}
      processing=false;
    });
  };
  await tick();setInterval(()=>void tick().catch(()=>{}),intervalMs);
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url))) {
  (process.argv[2]==='--daemon'?daemon():run(process.argv[2])).then(value=>{if(value)console.log(JSON.stringify(value));if(value&&value.status!=='succeeded')process.exitCode=1;},
    error=>{console.log(JSON.stringify({status:'failed',reason:/^[A-Z0-9_]+$/.test(error?.message??'')?error.message:'SERVER_CONTROL_FAILED'}));process.exitCode=1;});
}
