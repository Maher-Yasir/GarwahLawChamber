import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { bootstrapAdmin, getUserById, recordSecurityEvent } from '@/lib/chamber-ops';
import { hashPassword } from '@/lib/password';
import { cloudflareEnv } from '@/lib/server-db';
import { setSession } from '@/lib/session';
import { checkRateLimit, rejectCrossOriginRequest } from '@/lib/rate-limit';
import { readJsonBody } from '@/lib/request-validation';

export async function POST(req: Request) {
  const rateLimitResponse = await checkRateLimit(req, 'auth');
  if (rateLimitResponse) return rateLimitResponse;
  const originResponse = rejectCrossOriginRequest(req);
  if (originResponse) return originResponse;

  try {
    const setupSecret = (await cloudflareEnv()).INITIAL_ADMIN_SETUP_SECRET;
    if (!setupSecret || setupSecret.length < 32) {
      return NextResponse.json({ error: 'Initial admin setup is not enabled.' }, { status: 503 });
    }

    const authorization = req.headers.get('authorization') ?? '';
    const suppliedSecret = Buffer.from(authorization.replace(/^Bearer\s+/i, ''));
    const expectedSecret = Buffer.from(setupSecret);
    if (
      !/^Bearer\s+/i.test(authorization) ||
      suppliedSecret.length !== expectedSecret.length ||
      !timingSafeEqual(suppliedSecret, expectedSecret)
    ) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
    }

    const parsedBody = await readJsonBody(req, 16 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        {
          error: parsedBody.reason === 'too_large'
            ? 'Request is too large.'
            : parsedBody.reason === 'unreadable'
              ? 'Could not read the request. Please try again.'
              : 'Invalid setup details.',
        },
        { status: parsedBody.reason === 'too_large' ? 413 : parsedBody.reason === 'unreadable' ? 500 : 400 },
      );
    }
    const rawBody = parsedBody.value;
    if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
      return NextResponse.json({ error: 'Invalid setup details.' }, { status: 400 });
    }
    const body = rawBody as Record<string, unknown>;
    const username = String(body.username ?? '').trim().toLowerCase();
    const email = String(body.email ?? '').trim().toLowerCase();
    const name = String(body.name ?? '').trim();
    const password = String(body.password ?? '');

    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      return NextResponse.json({ error: 'Username must be 3-40 letters, numbers, dots, dashes or underscores.' }, { status: 400 });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 120) {
      return NextResponse.json({ error: 'Enter a valid email address and name.' }, { status: 400 });
    }
    if (password.length < 8 || password.length > 256) {
      return NextResponse.json({ error: 'Password must be 8-256 characters long.' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    let userId: string;
    try {
      userId = await bootstrapAdmin(username, email, passwordHash, name);
    } catch (error) {
      if (error instanceof Error && error.message.includes('already configured')) {
        return NextResponse.json({ error: 'Initial admin is already configured.' }, { status: 409 });
      }
      throw error;
    }

    const user = await getUserById(userId);
    if (!user) throw new Error('Initial admin was created but could not be loaded.');
    await recordSecurityEvent({
      actorId: user.id,
      actorRole: user.role,
      action: 'admin.bootstrap',
      targetType: 'user',
      targetId: user.id,
      outcome: 'success',
    });
    await setSession(user.id, user.sessionVersion ?? 1);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error('Initial admin setup failed:', error);
    return NextResponse.json({ error: 'Could not complete the initial admin setup.' }, { status: 500 });
  }
}
