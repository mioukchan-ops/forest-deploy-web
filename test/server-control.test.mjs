import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,nextResolve){
  return nextResolve(['./admin-auth','./runtime-path'].includes(specifier)?specifier+'.ts':specifier,context);
}});
const {parseRequest,registeredServers,requestServerControl,estimateDuration,readServerSnapshot,listServerCards}=await import('../src/lib/server-control.ts');
const {registered}=await import('../tools/server-control-operating.mjs');
const {validateJob,execute,run,recoverInterrupted,snapshot}=await import('../tools/server-control-worker.mjs');
const row={id:'dongMng-web',directory:'releases/20261023-210242/projects/dongMng-web',port:3620,task:'Forest-dongMng-web',runtimeMode:'standalone',healthPath:'/login'};
const job={id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',serverId:'dongMng-web',target:'prod',action:'restart',requestSource:'web',status:'queued',progressPercent:0,progressStage:'queued',createdAt:'2026-10-24T00:00:00Z'};
const temporary=()=>fs.mkdtempSync(path.join(os.tmpdir(),'forest-server-control-'));
test('request is strict and source catalog binds registered id, task and port',async()=>{
 assert.deepEqual(parseRequest({target:'prod',id:'dongMng-web',action:'restart'}),{target:'prod',id:'dongMng-web',action:'restart'});
 for(const value of [{target:'prod',id:'../../evil',action:'start'},{target:'dev',id:'toString',action:'stop'},
   {target:'prod',id:'dongMng-web',action:'start',command:'echo'}])assert.equal(parseRequest(value),null);
 const dir=temporary(),file=path.join(dir,'projects.json');
 try{fs.writeFileSync(file,JSON.stringify([row]));assert.equal((await registeredServers('prod',file))[0].port,3620);assert.equal((await registeredServers('dev',file))[0].port,4720);assert.equal(registered('dongMng-web',file).task,row.task);
  fs.writeFileSync(file,JSON.stringify([{...row,port:3621}]));await assert.rejects(registeredServers('prod',file),/SERVER_CATALOG_UNAVAILABLE/);assert.throws(()=>registered('dongMng-web',file),/SERVER_CATALOG_MISMATCH/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('web stop guards keep control website and authentication website available',async()=>{
 const dir=temporary(),file=path.join(dir,'projects.json');
 try{fs.writeFileSync(file,JSON.stringify([{...row,id:'forest-deploy-web',port:4630,task:'Forest-forest-deploy-web'}]));
  const response=await requestServerControl({target:'prod',id:'forest-deploy-web',action:'stop'},'web',{configFile:file,jobsFolder:dir});
  assert.equal(response.status,409);assert.equal(response.error,'CONTROL_SITE_STOP_BLOCKED');assert.equal(fs.readdirSync(dir).filter(x=>x.endsWith('.json')).length,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
 assert.throws(()=>validateJob({...job,serverId:'forest-deploy-web',action:'stop'}),/CONTROL_SITE_STOP_BLOCKED/);
 assert.throws(()=>validateJob({...job,serverId:'vastForest',action:'stop'}),/AUTH_WEB_STOP_BLOCKED/);
});
test('worker stages and verifies restart using fake process actions',async()=>{
 const stages=[],calls=[];
 await execute(job,{status:async()=>{calls.push('status');return 'running';},operate:async(_row,action)=>{calls.push(action);},wait:async(_row,state)=>{calls.push('wait:'+state);},onStage:(s,p)=>stages.push([s,p])});
 assert.deepEqual(stages,[['validating',10],['executing',35],['checking',75],['succeeded',100]]);
 assert.deepEqual(calls,['status','restart','wait:running']);
 let operated=false;await assert.rejects(execute({...job,action:'start'},{status:async()=> 'running',operate:async()=>{operated=true;}}),/SERVER_STATE_CONFLICT/);assert.equal(operated,false);
});
test('development helper contract and gate busy never execute a server action',async()=>{
 const calls=[],stages=[];
 await execute({...job,target:'dev'},{development:async(_id,action)=>{calls.push(action);return JSON.stringify({status:'ok',state:action==='status'?'running':'running'});},onStage:(s,p)=>stages.push([s,p])});
 assert.deepEqual(calls,['status','restart','status']);assert.equal(stages.at(-1)[1],100);
 const dir=temporary(),file=path.join(dir,job.id+'.json');
 try{fs.writeFileSync(file,JSON.stringify(job));let called=false;
  const result=await run(job.id,{jobsFolder:dir,reserve:()=>null,operation:async()=>{called=true;}});
  assert.equal(result.reason,'SERVER_OPERATION_BUSY');assert.equal(called,false);assert.equal(JSON.parse(fs.readFileSync(file)).status,'failed');
  assert.equal(JSON.parse(fs.readFileSync(file)).progressStage,'validating');
  fs.writeFileSync(file,JSON.stringify({...job,serverId:'not-registered'}));
  const invalid=await run(job.id,{jobsFolder:dir,reserve:()=>{called=true;}});
  assert.equal(invalid.status,'blocked_configuration');assert.equal(called,false);assert.equal(JSON.parse(fs.readFileSync(file)).reason,'SERVER_UNKNOWN');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('failed production restart attempts to restore the previous running state',async()=>{
 let reads=0;const actions=[];
 await assert.rejects(execute(job,{status:async()=>++reads===1?'running':'stopped',
  operate:async(_row,action)=>{actions.push(action);if(action==='restart')throw Error('SERVER_COMMAND_FAILED');},
  wait:async()=>{}}),/SERVER_RESTART_RECOVERED_AFTER_FAILURE/);
 assert.deepEqual(actions,['restart','start']);
 await assert.rejects(execute(job,{status:async()=> 'running',operate:async()=>{throw Error('SERVER_COMMAND_FAILED');},
  wait:async()=>{throw Error('SERVER_HEALTH_FAILED');}}),/SERVER_RECOVERY_REQUIRES_OPERATOR/);
});
test('failed health check retains checking stage and 75 percent',async()=>{
 const dir=temporary(),file=path.join(dir,job.id+'.json');
 try{fs.writeFileSync(file,JSON.stringify(job));
  const result=await run(job.id,{jobsFolder:dir,reserve:()=>({release(){}}),operation:async(_job,{onStage})=>{
   onStage('validating',10);onStage('executing',35);onStage('checking',75);throw Error('SERVER_HEALTH_FAILED');
  }});
  const stored=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.equal(result.reason,'SERVER_HEALTH_FAILED');assert.equal(stored.status,'failed');
  assert.equal(stored.progressStage,'checking');assert.equal(stored.progressPercent,75);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('ETA uses only older successful matching actions',()=>{
 const complete=[20,40,60].map((seconds,index)=>({...job,id:String(index),status:'succeeded',startedAt:'2026-10-23T23:00:00Z',finishedAt:new Date(Date.parse('2026-10-23T23:00:00Z')+seconds*1000).toISOString()}));
 assert.equal(estimateDuration(job,complete),40);
 assert.equal(estimateDuration(job,[{...complete[0],action:'stop'},{...complete[1],status:'failed'}]),null);
});
test('status uses a fresh privileged snapshot and fails closed when stale',async()=>{
 const dir=temporary(),file=path.join(dir,'projects.json'),snapshot=path.join(dir,'status.json');
 try{fs.writeFileSync(file,JSON.stringify([row]));
  fs.writeFileSync(snapshot,JSON.stringify({version:1,checkedAt:new Date().toISOString(),servers:[{target:'prod',id:row.id,state:'running'}]}));
  assert.equal((await readServerSnapshot(snapshot)).servers[0].state,'running');
  assert.equal((await listServerCards('prod',file,snapshot,async()=>true))[0].state,'running');
  fs.writeFileSync(snapshot,JSON.stringify({version:1,checkedAt:'2020-01-01T00:00:00Z',servers:[{target:'prod',id:row.id,state:'running'}]}));
  assert.equal(await readServerSnapshot(snapshot),null);
  const unavailable=(await listServerCards('prod',file,snapshot))[0];assert.equal(unavailable.state,'unavailable');assert.equal(unavailable.actions.restart,false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('live response checks reject stale running states without enabling unverified control',async()=>{
 const dir=temporary(),file=path.join(dir,'projects.json'),snapshot=path.join(dir,'status.json');
 try{fs.writeFileSync(file,JSON.stringify([row]));
  const save=(target,state,reason)=>fs.writeFileSync(snapshot,JSON.stringify({version:1,checkedAt:new Date().toISOString(),servers:[{target,id:row.id,state,reason}]}));
  save('prod','running');let calls=0;
  const failed=(await listServerCards('prod',file,snapshot,async url=>{calls++;assert.equal(url,'http://127.0.0.1:3620/login');return false;}))[0];
  assert.equal(failed.state,'unknown');assert.equal(failed.reason,'SERVER_HEALTH_FAILED');assert.ok(Object.values(failed.actions).every(value=>!value));assert.equal(calls,1);
  assert.equal((await listServerCards('prod',file,snapshot))[0].state,'unknown','automatic read cannot restore stale healthy status');
  assert.equal((await listServerCards('prod',file,snapshot,async()=>true))[0].state,'running');
  assert.equal((await listServerCards('prod',file,snapshot))[0].state,'running');
  save('dev','stopped');
  const changed=(await listServerCards('dev',file,snapshot,async url=>{assert.equal(url,'http://192.168.0.2:4720/login');return true;}))[0];
  assert.equal(changed.state,'unknown');assert.equal(changed.reason,'SERVER_STATE_CONFLICT');assert.ok(Object.values(changed.actions).every(value=>!value));
  assert.equal((await listServerCards('dev',file,snapshot,async()=>false))[0].state,'stopped');
  save('dev','unavailable','DEV_FIRST_DEPLOY_REQUIRED');
  const missing=(await listServerCards('dev',file,snapshot,async()=>{throw Error('MUST_NOT_PROBE_UNCONFIGURED');}))[0];
  assert.equal(missing.state,'unavailable');assert.equal(missing.reason,'DEV_FIRST_DEPLOY_REQUIRED');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('daemon recovery marks interrupted work failed without replay and keeps live gate owner untouched',()=>{
 const dir=temporary(),gate=path.join(dir,'gate'),jobs=path.join(dir,'jobs');fs.mkdirSync(gate);fs.mkdirSync(jobs);
 const file=path.join(jobs,job.id+'.json'),marker=path.join(jobs,`prod-${job.serverId}.request`);
 try{fs.writeFileSync(file,JSON.stringify({...job,status:'executing',progressStage:'executing',progressPercent:35}));fs.writeFileSync(marker,job.id);
  fs.writeFileSync(path.join(gate,'server.active'),JSON.stringify({pid:process.pid}));
  assert.equal(recoverInterrupted({jobsFolder:jobs,operationGate:gate}),0);assert.equal(JSON.parse(fs.readFileSync(file)).status,'executing');
  fs.unlinkSync(path.join(gate,'server.active'));
  assert.equal(recoverInterrupted({jobsFolder:jobs,operationGate:gate}),1);
  assert.equal(JSON.parse(fs.readFileSync(file)).reason,'SERVER_WORKER_INTERRUPTED');assert.equal(JSON.parse(fs.readFileSync(file)).progressStage,'executing');assert.equal(fs.existsSync(marker),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('snapshot asks development for all seven states once and retains production states',async()=>{
 const dir=temporary(),file=path.join(dir,'snapshot.json');let calls=0;
 try{await snapshot({outputFile:file,productionStatus:async()=> 'running',developmentStatus:async()=>{calls++;return JSON.stringify({status:'ok',servers:[
  {id:'vastForest',state:'running'},{id:'vastForest-erp',state:'stopped'},{id:'dongMng-web',state:'running'},
  {id:'edu-ai-admin-web',state:'running'},{id:'edu-ai-student-web',state:'running'},
  {id:'edu-ai-academy-web',state:'unknown',reason:'DEV_FIRST_DEPLOY_REQUIRED'},{id:'edu-ai-parent-web',state:'unavailable'},
 ]});}});
  const saved=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(calls,1);
  assert.equal(saved.servers.filter(server=>server.target==='prod'&&server.state==='running').length,8);
  assert.equal(saved.servers.filter(server=>server.target==='dev').length,7);
  assert.equal(saved.servers.find(server=>server.target==='dev'&&server.id==='vastForest-erp').state,'stopped');
  assert.equal(saved.servers.find(server=>server.target==='dev'&&server.id==='edu-ai-academy-web').state,'unknown');
  assert.equal(saved.servers.find(server=>server.target==='dev'&&server.id==='edu-ai-academy-web').reason,'DEV_FIRST_DEPLOY_REQUIRED');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
