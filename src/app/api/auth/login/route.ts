import { NextResponse } from 'next/server';
import { findUserByLogin, recordSecurityEvent } from '@/lib/chamber-ops';
import { setSession } from '@/lib/session';
import { isLiveConfigured } from '@/lib/server-db';
import { checkRateLimit, rejectCrossOriginRequest } from '@/lib/rate-limit';
import { readJsonBody } from '@/lib/request-validation';

export async function POST(req: Request) {
  const rateLimitResponse = await checkRateLimit(req, 'auth');
  if (rateLimitResponse) return rateLimitResponse;
  const originResponse = rejectCrossOriginRequest(req);
  if (originResponse) return originResponse;

  try {
    if (!(await isLiveConfigured())) {
      return NextResponse.json({ error: 'Cloudflare D1 is not configured.' }, { status: 503 });
    }
    const parsedBody = await readJsonBody(req, 16 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        {
          error: parsedBody.reason === 'too_large'
            ? 'Request is too large.'
            : parsedBody.reason === 'unreadable'
              ? 'Could not read the request. Please try again.'
              : 'Enter username or email and password.',
        },
        { status: parsedBody.reason === 'too_large' ? 413 : parsedBody.reason === 'unreadable' ? 500 : 400 },
      );
    }
    const rawBody = parsedBody.value;
    if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Enter username or email and password.' }, { status: 400 });
    }
    const body = rawBody as Record<string, unknown>;
    const identifier = typeof body.identifier === 'string' ? body.identifier : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!identifier.trim() || identifier.length > 254 || !password || password.length > 256) {
      return NextResponse.json({ error: 'Enter username or email and password.' }, { status: 400 });
    }
    const user = await findUserByLogin(identifier, password);
    if (!user) {
      await recordSecurityEvent({ action: 'auth.login', outcome: 'denied' });
      return NextResponse.json({ error: 'Incorrect username or password.' }, { status: 401 });
    }
    await recordSecurityEvent({
      actorId: user.id,
      actorRole: user.role,
      action: 'auth.login',
      targetType: 'user',
      targetId: user.id,
      outcome: 'success',
    });
    await setSession(user.id, user.sessionVersion ?? 1);
    return NextResponse.json(
      { user },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    console.error('Login request failed:', e);
    return NextResponse.json({ error: 'Could not sign in. Please try again.' }, { status: 500 });
  }
}
