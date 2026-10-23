import { NextResponse } from 'next/server';
import { cookieName, loginAdministrator, sameOrigin, sealSession } from '@/lib/admin-auth';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'INVALID_ORIGIN' }, { status: 403 });
  if (!process.env.FOREST_DEPLOY_RUN_TOKEN) return NextResponse.json({ error: 'AUTH_CONFIGURATION_REQUIRED' }, { status: 503 });
  try {
    const reader = request.body?.getReader();
    if (!reader) return NextResponse.json({ error: 'LOGIN_FAILED' }, { status: 400 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) {
        await reader.cancel();
        return NextResponse.json({ error: 'INPUT_TOO_LARGE' }, { status: 413 });
      }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    const { email, password } = JSON.parse(text);
    if (typeof email !== 'string' || typeof password !== 'string' || !email.includes('@') || email.length > 254 || !password || password.length > 128)
      return NextResponse.json({ error: 'LOGIN_FAILED' }, { status: 400 });
    const session = await loginAdministrator(email.trim(), password);
    if (!session) return NextResponse.json({ error: 'LOGIN_FAILED' }, { status: 401 });
    const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(cookieName, sealSession(session), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 8 * 3600 });
    return response;
  } catch { return NextResponse.json({ error: 'LOGIN_UNAVAILABLE' }, { status: 503 }); }
}
