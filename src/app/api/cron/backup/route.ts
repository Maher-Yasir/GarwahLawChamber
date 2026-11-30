import { snapshotBackup } from '@/lib/chamber-ops';
import { cloudflareEnv } from '@/lib/server-db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { CRON_SECRET } = await cloudflareEnv();
  if (!CRON_SECRET) return new Response('Cron secret is not configured.', { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  try {
    const result = await snapshotBackup();
    return Response.json({ ok: true, ...result });
  } catch (e) {
    return new Response((e as Error).message, { status: 500 });
  }
}
