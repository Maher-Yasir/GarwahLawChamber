import { NextResponse } from 'next/server';
import { authenticateActor } from '@/lib/server-authorization';
import { serviceDb } from '@/lib/server-db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    const actor = auth.actor;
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
