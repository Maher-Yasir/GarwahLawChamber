// Sends SMS for hearings due tomorrow (Pakistan time) to the admin, client and linked associates.
import { fromRow } from '@/lib/mapping';
import { buildReminders } from '@/lib/reminders';
import { sendSms } from '@/lib/sms';
import { cloudflareEnv, serviceDb } from '@/lib/server-db';
import { checkRateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

type CaseRow = { associate_ids: string | null; [column: string]: unknown };
type AssociateRow = { id: string; name: string; phone: string | null };
type SettingsRow = { value: string | null };

export async function GET(req: Request) {
  try {
    const env = await cloudflareEnv();
    if (!env.CRON_SECRET || env.CRON_SECRET.length < 32) {
      return new Response('A strong cron secret is not configured.', { status: 503 });
    }
    if (req.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) {
      return new Response('Unauthorized', { status: 401 });
    }
    const rateLimitResponse = await checkRateLimit(req, 'api', 'scheduled-reminders');
    if (rateLimitResponse) return rateLimitResponse;

    const db = await serviceDb();
    const date = new Date(Date.now() + 24 * 3600e3).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    const [caseResult, associateResult, setting] = await Promise.all([
      db.prepare(`
      SELECT c.*, GROUP_CONCAT(ca.associate_id, '|') AS associate_ids
      FROM cases c
      LEFT JOIN case_associates ca ON ca.case_id = c.id
      WHERE c.status = ? AND c.next_hearing = ?
      GROUP BY c.id
      `).bind('active', date).all<CaseRow>(),
      db.prepare('SELECT id, name, phone FROM associates').all<AssociateRow>(),
      db.prepare('SELECT value FROM settings WHERE key = ?').bind('advocate_phone').first<SettingsRow>(),
    ]);
    if (!caseResult.success || !associateResult.success) {
      console.error('Could not load tomorrow reminder data:', { caseResult, associateResult });
      return new Response('Could not load reminder data.', { status: 500 });
    }

    const cases = caseResult.results.map((row) => fromRow({
      ...row,
      case_associates: (row.associate_ids ?? '').split('|').filter(Boolean).map((associate_id) => ({ associate_id })),
    }));
    const advocate = setting?.value || env.ADVOCATE_PHONE || '';
    const associates = associateResult.results.map((row) => ({ id: row.id, name: row.name, phone: row.phone ?? '' }));
    const reminders = buildReminders(cases, associates, advocate, date);

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    for (const reminder of reminders) {
      if (!reminder.num) {
        skipped++;
        continue;
      }

      const insert = await db.prepare(`
      INSERT OR IGNORE INTO reminder_log (case_id, hearing_date, phone, recipient, body)
      VALUES (?, ?, ?, ?, ?)
      `).bind(reminder.caseId, date, reminder.num, reminder.who, reminder.text).run();
      if (!insert.success) {
        failed++;
        console.error('Could not record reminder before sending SMS:', insert);
        continue;
      }
      if (insert.meta.changes === 0) {
        skipped++;
        continue;
      }

      let response: string;
      try {
        response = await sendSms(reminder.num, reminder.text);
        sent++;
      } catch (error) {
        failed++;
        response = `ERROR: ${error instanceof Error ? error.message : 'SMS delivery failed.'}`;
      }

      const update = await db.prepare(`
      UPDATE reminder_log SET provider_response = ?
      WHERE case_id = ? AND hearing_date = ? AND phone = ?
      `).bind(response, reminder.caseId, date, reminder.num).run();
      if (!update.success) {
        console.error('Could not update reminder delivery status:', update.error);
        failed++;
      }
    }
    return Response.json({ date, sent, skipped, failed });
  } catch (error) {
    console.error('Scheduled reminder run failed:', error);
    return new Response('Could not complete the reminder run.', { status: 500 });
  }
}
