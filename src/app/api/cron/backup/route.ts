import { snapshotBackup } from '@/lib/chamber-ops';
import { cloudflareEnv } from '@/lib/server-db';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { CRON_SECRET } = await cloudflareEnv();
    if (!CRON_SECRET || CRON_SECRET.length < 32) {
      return new Response('A strong cron secret is not configured.', { status: 503 });
    }
    if (req.headers.get('authorization') !== `Bearer ${CRON_SECRET}`) {
      return new Response('Unauthorized', { status: 401 });
    }

    const rateLimitResponse = await checkRateLimit(req, 'api', 'scheduled-backup');
    if (rateLimitResponse) return rateLimitResponse;

    const result = await snapshotBackup();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    console.error('Scheduled backup failed:', error);
    return new Response('Could not complete the backup.', { status: 500 });
  }
}
