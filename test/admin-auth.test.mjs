import test from 'node:test';
import assert from 'node:assert/strict';
import { sealSession, openSession, isSuperAdministrator, apiAuthorized } from '../src/lib/admin-auth.ts';
test('only authenticated highest administrator with changed password may manage deployment', () => {
  assert.equal(isSuperAdministrator({ administrator: { is_super_admin: true, must_change_password: false } }), true);
  for (const admin of [{ is_super_admin: false, must_change_password: false }, { is_super_admin: true, must_change_password: true }, {}, { is_super_admin: 'true', must_change_password: false }])
    assert.equal(isSuperAdministrator({ administrator: admin }), false);
  assert.equal(isSuperAdministrator(null), false);
});
test('encrypted sessions reject tampering, expiration and the wrong server secret; AI bearer is constant-time checked', () => {
  const secret = 'test-only-secret-value-32-characters', session = { cookies: 'bf-access=test-access; bf-refresh=test-refresh', expires: Date.now() + 60_000 };
  const sealed = sealSession(session, secret);
  assert.deepEqual(openSession(sealed, secret), session);
  assert.equal(sealed.includes('test-access'), false);
  assert.equal(openSession(sealed, secret + '!'), null);
  assert.equal(openSession('AAAA' + sealed.slice(4), secret), null);
  assert.equal(openSession(sealSession({ ...session, expires: Date.now() - 1 }, secret), secret), null);
  assert.equal(apiAuthorized('Bearer ' + secret, secret), true);
  assert.equal(apiAuthorized('Bearer bad', secret), false);
});
