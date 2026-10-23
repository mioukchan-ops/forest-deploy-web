import { NextRequest, NextResponse } from 'next/server';
import { apiAuthorized, checkAdministrator, cookieName, openSession, sameOrigin, sealSession } from './lib/admin-auth';

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const headers = new Headers(request.headers);
  headers.delete('x-forest-request-source');
  if (pathname === '/login' || pathname === '/api/auth/login') return NextResponse.next({ request: { headers } });
  // The profile route verifies the sealed cookie and current administrator role itself.
  if (pathname === '/api/auth/profile' && request.method === 'GET') {
    headers.delete('authorization');
    return NextResponse.next({ request: { headers } });
  }
  const bearer = apiAuthorized(request.headers.get('authorization'));
  if (bearer && pathname.startsWith('/api/')) {
    headers.set('x-forest-request-source', 'ai');
    return NextResponse.next({ request: { headers } });
  }
  if (!['GET', 'HEAD'].includes(request.method) && !sameOrigin(request)) return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  const session = openSession(request.cookies.get(cookieName)?.value);
  let verified = null;
  try { if (session) verified = await checkAdministrator(session); } catch { /* Fail closed if the authority is unavailable. */ }
  if (!verified) return pathname.startsWith('/api/') ? NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401 }) : NextResponse.redirect(new URL('/login', request.url));
  headers.set('authorization', `Bearer ${process.env.FOREST_DEPLOY_RUN_TOKEN}`);
  headers.set('x-forest-request-source', 'web');
  const response = NextResponse.next({ request: { headers } });
  response.cookies.set(cookieName, sealSession(verified), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: Math.max(0, Math.floor((verified.expires - Date.now()) / 1000)) });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|fonts/|brand/|favicon.ico).*)'] };
