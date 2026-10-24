import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeServices } from '../src/lib/service-overview.ts';

test('overview counts unknown services separately and active actions override a stale running state only in their environment', () => {
  const cards = [{id:'a',state:'running'},{id:'b',state:'stopped'},{id:'c',state:'unavailable'}];
  const jobs = [{target:'dev',serverId:'a',status:'checking'},{target:'prod',serverId:'b',status:'queued'}];
  assert.deepEqual(summarizeServices({resource:'server',target:'dev'}, cards, jobs), {
    resource:'server',target:'dev',available:true,total:3,running:0,stopped:1,processing:1,attention:1,firstDeploymentRequired:0,
  });
  assert.equal(summarizeServices({resource:'database',target:'dev'}, cards, jobs).running,1);
});
test('failed discovery is not reported as an empty or healthy environment', () => {
  const group = {resource:'database',target:'prod'};
  assert.equal(summarizeServices(group,null,[]).available,false);
  assert.equal(summarizeServices(group,[],null).total,null);
  assert.deepEqual(summarizeServices(group,[],[]), {...group,available:true,total:0,running:0,stopped:0,processing:0,attention:0,firstDeploymentRequired:0});
});
test('first deployment requirements explain attention without counting unknown failures or an active deployment twice', () => {
  const cards = [{id:'first',state:'unavailable',reason:'DEV_FIRST_DEPLOY_REQUIRED'},
    {id:'active',state:'unavailable',reason:'DEV_FIRST_DEPLOY_REQUIRED'},
    {id:'failed',state:'unknown',reason:'DEV_WEB_HEALTH_FAILED'}];
  const jobs = [{target:'dev',serverId:'active',status:'checking'}];
  const result = summarizeServices({resource:'server',target:'dev'},cards,jobs);
  assert.equal(result.attention,2);
  assert.equal(result.processing,1);
  assert.equal(result.firstDeploymentRequired,1);
  assert.equal(summarizeServices({resource:'server',target:'prod'},cards,[]).firstDeploymentRequired,0);
});
