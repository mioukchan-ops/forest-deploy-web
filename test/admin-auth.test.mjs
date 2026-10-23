import test from 'node:test';
import assert from 'node:assert/strict';
import { sealSession, openSession, isSuperAdministrator, apiAuthorized, readAdministratorProfile } from '../src/lib/admin-auth.ts';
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
test('profile uses the existing session and returns only display fields after highest-administrator validation', async (t) => {
  const session = { cookies: 'bf-access=test-access; bf-refresh=test-refresh', expires: Date.now() + 60_000 };
  let administrator = { is_super_admin: true, must_change_password: false, display_name: 'Test administrator', email: 'fixture@example.invalid', secret: 'must-not-leak' };
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++;
    assert.equal(url, 'http://127.0.0.1:3500/api/admin/context');
    assert.equal(options.headers.Cookie, session.cookies);
    assert.equal(options.cache, 'no-store');
    return Response.json({ administrator, otherPrivateData: 'must-not-leak' });
  });
  assert.deepEqual(await readAdministratorProfile(session), { session, profile: { name: 'Test administrator', email: 'fixture@example.invalid', imageUrl: null } });
  assert.equal(calls, 1);
  administrator = { ...administrator, avatar_url: 'https://example.invalid/photo.png' };
  assert.equal((await readAdministratorProfile(session)).profile.imageUrl, administrator.avatar_url);
  for (const avatar_url of ['javascript:alert(1)', 'data:text/html,private', 'https://secret@example.invalid/photo.png', '/old-photo']) {
    administrator = { ...administrator, avatar_url };
    assert.equal((await readAdministratorProfile(session)).profile.imageUrl, null);
  }
  administrator = { ...administrator, is_super_admin: false };
  assert.equal(await readAdministratorProfile(session), null);
  administrator = { ...administrator, is_super_admin: true, must_change_password: true };
  assert.equal(await readAdministratorProfile(session), null);
});
test('profile refreshes upstream cookies from its single validation request', async (t) => {
  const session = { cookies: 'bf-access=old; bf-refresh=old-refresh', expires: Date.now() + 60_000 };
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    const headers = new Headers();
    headers.append('Set-Cookie', 'bf-access=new; HttpOnly');
    headers.append('Set-Cookie', 'bf-refresh=new-refresh; HttpOnly');
    return Response.json({ administrator: { is_super_admin: true, must_change_password: false } }, { headers });
  });
  const result = await readAdministratorProfile(session);
  assert.equal(calls, 1);
  assert.equal(result.session.cookies, 'bf-access=new; bf-refresh=new-refresh');
  assert.deepEqual(result.profile, { name: '관리자', email: '', imageUrl: null });
});
test('profile denies provider failure and non-admin responses', async (t) => {
  const session = { cookies: 'bf-access=test; bf-refresh=test', expires: Date.now() + 60_000 };
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  assert.equal(await readAdministratorProfile(session), null);
  fetchMock.mock.mockImplementation(async () => Response.json({ administrator: { is_super_admin: false, must_change_password: false } }));
  assert.equal(await readAdministratorProfile(session), null);
  fetchMock.mock.mockImplementation(async () => Response.json({ administrator: { is_super_admin: true, must_change_password: true } }));
  assert.equal(await readAdministratorProfile(session), null);
});
