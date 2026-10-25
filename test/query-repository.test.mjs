import test from 'node:test';
import assert from 'node:assert/strict';
import { query, clearQueries, QueryError } from '../src/lib/query-repository.ts';

test('dashboard and notifications share reads; manual refresh and failure recovery fetch current state', async t => {
  clearQueries();
  let calls=0, status=200, release;
  t.mock.method(globalThis,'fetch',async()=>{calls++;await new Promise(resolve=>{release=resolve;});return Response.json({version:calls},{status});});
  const screen=query('/api/batch'), notification=query('/api/batch');
  release();assert.deepEqual(await screen,await notification);assert.equal(calls,1);
  assert.deepEqual(await query('/api/batch'),{version:1});assert.equal(calls,1);
  const manual=query('/api/batch',{fresh:true});release();assert.deepEqual(await manual,{version:2});
  status=503;const failed=query('/api/batch',{fresh:true});release();await assert.rejects(failed,e=>e instanceof QueryError&&e.status===503);
  status=200;const retry=query('/api/batch');release();assert.deepEqual(await retry,{version:4});clearQueries();
});

test('leaving one screen does not abort another reader; logout clears data and aborts pending reads', async t => {
  clearQueries();let release,networkSignal,calls=0;
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls++;networkSignal=options.signal;await new Promise(resolve=>{release=resolve;});return Response.json({version:calls});});
  const controller=new AbortController(), screen=query('/api/backups',{signal:controller.signal}), notification=query('/api/backups');
  controller.abort();await assert.rejects(screen,{name:'AbortError'});assert.equal(networkSignal.aborted,false);
  release();assert.deepEqual(await notification,{version:1});
  const old=query('/api/backups',{fresh:true});const oldRelease=release;clearQueries();assert.equal(networkSignal.aborted,true);
  const fresh=query('/api/backups');oldRelease();await old;release();await fresh;assert.equal(calls,3);
  assert.deepEqual(await query('/api/backups'),{version:3});clearQueries();
});

test('authentication is not retained and unauthorized reads discard cached operational data', async t => {
  clearQueries();let status=200,calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({version:calls},{status});});
  await query('/api/auth/profile');await query('/api/auth/profile');assert.equal(calls,2);
  await query('/api/projects');status=401;
  await assert.rejects(query('/api/batch'),e=>e.status===401);status=200;
  await query('/api/projects');assert.equal(calls,5);clearQueries();
});

test('operational snapshots expire after one second and refresh joins an already running read', async t => {
  clearQueries();t.mock.timers.enable({apis:['Date']});let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({version:calls});});
  const read=query('/api/batch'),refresh=query('/api/batch',{fresh:true});
  assert.deepEqual(await read,await refresh);assert.equal(calls,1);
  t.mock.timers.tick(1001);assert.deepEqual(await query('/api/batch'),{version:2});clearQueries();
});

test('session loss aborts concurrent status reads with AbortError rather than a timeout', async t => {
  clearQueries();let unauthorized;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='/api/deploy/status'){await new Promise(resolve=>{unauthorized=resolve;});return Response.json({}, {status:401});}
    return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(options.signal.reason),{once:true}));
  });
  const status=query('/api/deploy/status'),batch=query('/api/batch');
  const results=Promise.allSettled([status,batch]);unauthorized();
  const [denied,cancelled]=await results;
  assert.equal(denied.reason.status,401);assert.equal(cancelled.reason.name,'AbortError');clearQueries();
});

test('remote status reads allow administrator verification plus the development SSH budget', async t => {
  clearQueries(); const budgets = [];
  t.mock.method(AbortSignal, 'timeout', milliseconds => { budgets.push(milliseconds); return new AbortController().signal; });
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  for (const url of ['/api/databases?target=dev', '/api/servers?target=prod&refresh=1', '/api/service-overview', '/api/batch']) await query(url);
  assert.deepEqual(budgets, [30000, 30000, 30000, 10000]); clearQueries();
});
