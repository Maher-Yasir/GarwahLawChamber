import { NextResponse } from 'next/server';
import { clearSession, readSession } from '@/lib/session';
import { getCaseById, getUserById } from '@/lib/chamber-ops';
import { isLiveConfigured } from '@/lib/server-db';
import { checkRateLimit, RateLimitGroup, rejectCrossOriginRequest } from '@/lib/rate-limit';
import { Case, User } from '@/lib/types';

export type ActorAuth =
  | { authorized: true; actor: User }
  | { authorized: false; response: NextResponse };

export async function authenticateActor(
  request: Request,
  limitGroup: RateLimitGroup = 'api',
): Promise<ActorAuth> {
  const rateLimitResponse = await checkRateLimit(request, limitGroup);
  if (rateLimitResponse) return { authorized: false, response: rateLimitResponse };

  const originResponse = rejectCrossOriginRequest(request);
  if (originResponse) return { authorized: false, response: originResponse };

  if (!(await isLiveConfigured())) {
    return {
      authorized: false,
      response: NextResponse.json({ error: 'Cloudflare D1 is not configured.' }, { status: 503 }),
    };
  }

  const session = await readSession();
  if (!session) {
    return { authorized: false, response: NextResponse.json({ error: 'Please sign in.' }, { status: 401 }) };
  }

  const actor = await getUserById(session.userId);
  if (!actor) {
    return {
      authorized: false,
      response: NextResponse.json({ error: 'Session expired. Sign in again.' }, { status: 401 }),
    };
  }
  if ((actor.sessionVersion ?? 1) !== session.sessionVersion) {
    await clearSession();
    return {
      authorized: false,
      response: NextResponse.json({ error: 'Password changed. Sign in again.' }, { status: 401 }),
    };
  }

  return { authorized: true, actor };
}

export type CaseAccess =
  | { authorized: true; caseData: Case }
  | { authorized: false; response: NextResponse };

export async function authorizeCaseAccess(actor: User, caseId: string): Promise<CaseAccess> {
  const caseData = await getCaseById(caseId);
  if (!caseData) {
    return { authorized: false, response: NextResponse.json({ error: 'Case not found.' }, { status: 404 }) };
  }
  if (actor.role === 'associate' && (!actor.associateId || !caseData.assoc.includes(actor.associateId))) {
    return {
      authorized: false,
      response: NextResponse.json({ error: 'You are not authorized to access this case.' }, { status: 403 }),
    };
  }
  return { authorized: true, caseData };
}
