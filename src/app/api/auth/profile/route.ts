import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { cookieName, openSession, readAdministratorProfile } from '@/lib/admin-auth';
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  const session = openSession((await cookies()).get(cookieName)?.value);
  if (!session) return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401, headers });
  try {
    const profile = await readAdministratorProfile(session);
    return profile ? NextResponse.json(profile, { headers }) : NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401, headers });
  } catch { return NextResponse.json({ error: 'PROFILE_UNAVAILABLE' }, { status: 503, headers }); }
}
