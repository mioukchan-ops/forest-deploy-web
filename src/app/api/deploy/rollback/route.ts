import { NextResponse } from 'next/server';
import { authorized, enqueueRollback } from '@/lib/deploy-runner';
export async function POST(request: Request) {
  if (!authorized(request.headers.get('authorization')?.replace(/^Bearer /, '') ?? null, process.env.FOREST_DEPLOY_RUN_TOKEN))
    return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401 });
  try {
    const body = await request.json();
    const result = await enqueueRollback(body?.id, request.headers.get('x-forest-request-source') === 'web' ? 'web' : 'ai');
    return NextResponse.json(result, { status: 'code' in result ? 409 : 202 });
  } catch { return NextResponse.json({ error: 'ROLLBACK_REQUEST_FAILED' }, { status: 400 }); }
}
