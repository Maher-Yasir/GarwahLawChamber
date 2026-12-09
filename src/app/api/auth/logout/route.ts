import { NextResponse } from 'next/server';
import { clearSession, readSession } from '@/lib/session';
import { checkRateLimit, rejectCrossOriginRequest } from '@/lib/rate-limit';
import { recordSecurityEvent } from '@/lib/chamber-ops';

export async function POST(req: Request) {
  const rateLimitResponse = await checkRateLimit(req, 'api');
  if (rateLimitResponse) return rateLimitResponse;
  const originResponse = rejectCrossOriginRequest(req);
  if (originResponse) return originResponse;

  try {
    const session = await readSession();
    await clearSession();
    if (session) {
      await recordSecurityEvent({
        actorId: session.userId,
        action: 'auth.logout',
        targetType: 'user',
        targetId: session.userId,
        outcome: 'success',
      });
    }
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Sign-out failed:', error);
    return NextResponse.json({ error: 'Could not securely sign out.' }, { status: 500 });
  }
}
