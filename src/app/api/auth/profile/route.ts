import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { cookieName, openSession, readAdministratorProfile, sealSession } from '@/lib/admin-auth';
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  const session = openSession((await cookies()).get(cookieName)?.value);
  if (!session) return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401, headers });
  try {
    const verified = await readAdministratorProfile(session);
    if (!verified) return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401, headers });
    const response = NextResponse.json(verified.profile, { headers });
    response.cookies.set(cookieName, sealSession(verified.session), { httpOnly: true,
      secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/',
      maxAge: Math.max(0, Math.floor((verified.session.expires - Date.now()) / 1000)) });
    return response;
  } catch { return NextResponse.json({ error: 'PROFILE_UNAVAILABLE' }, { status: 503, headers }); }
}
