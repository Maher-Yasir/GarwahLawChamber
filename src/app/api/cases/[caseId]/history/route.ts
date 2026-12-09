import { NextResponse } from 'next/server';
import { authenticateActor, authorizeCaseAccess } from '@/lib/server-authorization';
import { serviceDb } from '@/lib/server-db';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ caseId: string }> };

export async function GET(req: Request, { params }: RouteContext) {
  try {
    const { caseId } = await params;
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;

    const access = await authorizeCaseAccess(auth.actor, caseId);
    if (!access.authorized) return access.response;

    const db = await serviceDb();
    const result = await db.prepare(`
      SELECT id, event_type, summary, actor_name, created_at
      FROM case_activity WHERE case_id = ? ORDER BY created_at DESC LIMIT 100
    `).bind(caseId).all();

    if (!result.success) {
      console.error('Could not load case history:', result.error);
      return NextResponse.json({ error: 'Could not load case history.' }, { status: 500 });
    }

    return NextResponse.json(
      { data: result.results },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('Case history request failed:', error);
    return NextResponse.json({ error: 'Could not load case history.' }, { status: 500 });
  }
}
