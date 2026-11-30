import { NextResponse } from 'next/server';
import { clearSession, readSession } from '@/lib/session';
import { getUserById } from '@/lib/chamber-ops';
import { isLiveConfigured, serviceDb } from '@/lib/server-db';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isLiveConfigured())) {
    return NextResponse.json({ error: 'Cloudflare D1 is not configured.' }, { status: 503 });
  }

  try {
    const session = await readSession();
    if (!session) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });

    const actor = await getUserById(session.userId);
    if (!actor) return NextResponse.json({ error: 'Session expired. Sign in again.' }, { status: 401 });
    if ((actor.sessionVersion ?? 1) !== session.sessionVersion) {
      await clearSession();
      return NextResponse.json({ error: 'Password changed. Sign in again.' }, { status: 401 });
    }
    if (actor.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only the Super Admin can access enquiries.' }, { status: 403 });
    }

    const db = await serviceDb();
    const result = await db.prepare(`
      SELECT id, name, email, phone, subject, message, locale, email_status, created_at
      FROM contact_messages ORDER BY created_at DESC LIMIT 100
    `).all();

    if (!result.success) {
      console.error('Could not load contact enquiries:', result.error);
      return NextResponse.json({ error: 'Could not load enquiries.' }, { status: 500 });
    }

    return NextResponse.json(
      { data: result.results },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('Enquiry inbox request failed:', error);
    return NextResponse.json({ error: 'Could not load enquiries.' }, { status: 500 });
  }
}
