import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { cookieName, logoutAdministrator, openSession, sameOrigin } from '@/lib/admin-auth';
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  const session = openSession((await cookies()).get(cookieName)?.value);
  try { if (session) await logoutAdministrator(session); } catch { /* Always discard this site's cookie. */ }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieName, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 });
  return response;
}
