import { NextResponse } from 'next/server';
import { authenticateActor } from '@/lib/server-authorization';
import { getSecurityEvents } from '@/lib/chamber-ops';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    if (auth.actor.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only the Super Admin can access the security audit log.' }, { status: 403 });
    }

    return NextResponse.json(
      { data: await getSecurityEvents() },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('Security audit log request failed:', error);
    return NextResponse.json({ error: 'Could not load the security audit log.' }, { status: 500 });
  }
}
