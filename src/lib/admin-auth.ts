import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

type Session = { cookies: string; expires: number };
const upstream = 'http://127.0.0.1:3500';
const upstreamOrigin = 'https://vast-forest.com';
export const cookieName = 'forest-deploy-session';
function key(secret = process.env.FOREST_DEPLOY_RUN_TOKEN) {
  if (!secret || secret.length < 32) throw Error('AUTH_CONFIGURATION_REQUIRED');
  return createHash('sha256').update('forest-deploy-session-v1:' + secret).digest();
}
export function sealSession(session: Session, secret?: string): string {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  const bytes = Buffer.concat([cipher.update(JSON.stringify(session)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64url');
}
export function openSession(value: string | undefined, secret?: string): Session | null {
  try {
    if (!value || value.length > 16000) return null;
    const bytes = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key(secret), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const result = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')) as Session;
    if (!Number.isFinite(result.expires) || result.expires <= Date.now() || result.expires > Date.now() + 8 * 3600_000 + 60_000 ||
      typeof result.cookies !== 'string' || !/^bf-access=[^;\r\n]+; bf-refresh=[^;\r\n]+$/.test(result.cookies)) return null;
    return result;
  } catch { return null; }
}
export function apiAuthorized(header: string | null, secret = process.env.FOREST_DEPLOY_RUN_TOKEN): boolean {
  if (!header?.startsWith('Bearer ') || !secret || secret.length < 32) return false;
  const actual = Buffer.from(header.slice(7)), expected = Buffer.from(secret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function isSuperAdministrator(value: unknown): boolean {
  const admin = (value as { administrator?: { is_super_admin?: unknown; must_change_password?: unknown } } | null)?.administrator;
  return admin?.is_super_admin === true && admin.must_change_password === false;
}
function updateCookies(headers: Headers, current = ''): string {
  const jar = new Map(current.split('; ').filter(Boolean).map(pair => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
  for (const line of headers.getSetCookie()) {
    const pair = line.split(';')[0], equal = pair.indexOf('='), name = pair.slice(0, equal);
    if (name === 'bf-access' || name === 'bf-refresh') jar.set(name, pair.slice(equal + 1));
  }
  return `bf-access=${jar.get('bf-access') ?? ''}; bf-refresh=${jar.get('bf-refresh') ?? ''}`;
}
async function administratorContext(session: Session) {
  const response = await fetch(upstream + '/api/admin/context', { headers: { Cookie: session.cookies }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000) });
  if (!response.ok) return null;
  const context: unknown = await response.json();
  if (!isSuperAdministrator(context)) return null;
  return { session: { ...session, cookies: updateCookies(response.headers, session.cookies) }, administrator: (context as { administrator: Record<string, unknown> }).administrator };
}
export async function checkAdministrator(session: Session): Promise<Session | null> {
  return (await administratorContext(session))?.session ?? null;
}
/** Read only the signed-in administrator's display fields; never forward the provider context. */
export async function readAdministratorProfile(session: Session): Promise<{ profile: { name: string; email: string; imageUrl: string | null }; session: Session } | null> {
  const verified = await administratorContext(session);
  if (!verified) return null;
  const admin = verified.administrator;
  let imageUrl: string | null = null;
  if (typeof admin.avatar_url === 'string') {
    try { const url = new URL(admin.avatar_url); if (url.protocol === 'https:' && !url.username && !url.password) imageUrl = url.href; } catch { /* Existing default portrait handles missing/old image references. */ }
  }
  return { session: verified.session, profile: {
    name: typeof admin.display_name === 'string' ? admin.display_name : '관리자',
    email: typeof admin.email === 'string' ? admin.email : '', imageUrl,
  } };
}
export async function loginAdministrator(email: string, password: string): Promise<Session | null> {
  const response = await fetch(upstream + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: upstreamOrigin },
    body: JSON.stringify({ email, password }), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000) });
  if (!response.ok) return null;
  return checkAdministrator({ cookies: updateCookies(response.headers), expires: Date.now() + 8 * 3600_000 });
}
export async function logoutAdministrator(session: Session): Promise<void> {
  await fetch(upstream + '/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: upstreamOrigin, Cookie: session.cookies },
    body: '{}', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000) });
}
export function sameOrigin(request: Request): boolean {
  const expected = process.env.NODE_ENV === 'production' ? 'https://deploy.vast-forest.com' : new URL(request.url).origin;
  return request.headers.get('origin') === expected;
}
