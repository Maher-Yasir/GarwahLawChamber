import { NextResponse } from 'next/server';
import { getUserById } from '@/lib/chamber-ops';
import { clearSession, readSession } from '@/lib/session';
import { isLiveConfigured } from '@/lib/server-db';
import { checkRateLimit, rejectCrossOriginRequest } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const rateLimitResponse = await checkRateLimit(req, 'api');
  if (rateLimitResponse) return rateLimitResponse;

  try {
    const headers = { 'Cache-Control': 'private, no-store' };
    const originResponse = rejectCrossOriginRequest(req);
    if (originResponse) return originResponse;
    if (!(await isLiveConfigured())) {
      return NextResponse.json({ user: null }, { headers });
    }
    const session = await readSession();
    if (!session) return NextResponse.json({ user: null }, { headers });
    const user = await getUserById(session.userId);
    if (!user) return NextResponse.json({ user: null }, { headers });
    if ((user.sessionVersion ?? 1) !== session.sessionVersion) {
      await clearSession();
      return NextResponse.json({ user: null }, { headers });
    }
    return NextResponse.json({ user }, { headers });
  } catch (error) {
    console.error('Session check failed:', error);
    return NextResponse.json({ error: 'Could not verify the current session.' }, { status: 500 });
  }
}
