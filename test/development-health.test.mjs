import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { awaitStopped, health } from '../tools/development-receiver.mjs';

test('development stop waits beyond five seconds for actual port release and bounds permanent ownership', async () => {
  for (const releaseAt of [12_000, Infinity]) {
    let elapsed = 0;
    const options = { now: () => elapsed, sleep: async ms => { elapsed += ms; },
      isOpen: async port => { assert.equal(port, 4710); return elapsed < releaseAt; } };
    if (Number.isFinite(releaseAt)) {
      await awaitStopped(4710, options);
      assert.equal(elapsed, releaseAt);
    } else {
      await assert.rejects(awaitStopped(4710, options), /DEV_PORT_STILL_OWNED/);
      assert.equal(elapsed, 60_000);
    }
  }
});

test('development readiness accepts a cold response slower than the previous 800ms limit', async () => {
  const server = createServer((_request, response) => setTimeout(() => { response.writeHead(200); response.end('ready'); }, 1200));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await health(server.address().port, 4000); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('development readiness still rejects an unhealthy server within a bounded wait', async () => {
  const server = createServer((_request, response) => { response.writeHead(503); response.end('starting'); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { await assert.rejects(health(server.address().port, 700), /DEV_HEALTH_FAILED/); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
