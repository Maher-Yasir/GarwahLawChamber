import { NextResponse } from 'next/server';
import { cloudflareEnv, isLiveConfigured, serviceDb } from '@/lib/server-db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\0/g, '').trim() : '';
}

async function updateEmailStatus(
  db: D1Database,
  id: string,
  status: 'sent' | 'failed',
) {
  const result = await db.prepare('UPDATE contact_messages SET email_status = ? WHERE id = ?')
    .bind(status, id)
    .run();
  if (!result.success) console.error('Could not update contact email status:', result.error);
}

export async function POST(req: Request) {
  if (!(await isLiveConfigured())) {
    return NextResponse.json({ status: 'database_unavailable' }, { status: 503 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ status: 'invalid_input' }, { status: 400 });
  }
  if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
    return NextResponse.json({ status: 'invalid_input' }, { status: 400 });
  }

  const body = rawBody as Record<string, unknown>;
  const name = cleanText(body.name);
  const email = cleanText(body.email).toLowerCase();
  const phone = cleanText(body.phone);
  const subject = cleanText(body.subject).replace(/[\r\n]+/g, ' ');
  const message = cleanText(body.message);
  const locale = body.locale;

  if (
    name.length < 1 || name.length > 120 ||
    !EMAIL_PATTERN.test(email) || email.length > 254 ||
    phone.length > 40 ||
    subject.length < 1 || subject.length > 160 ||
    message.length < 1 || message.length > 5000 ||
    (locale !== 'en' && locale !== 'ur')
  ) {
    return NextResponse.json({ status: 'invalid_input' }, { status: 400 });
  }

  try {
    const db = await serviceDb();
    const id = crypto.randomUUID();
    const saved = await db.prepare(`
      INSERT INTO contact_messages (id, name, email, phone, subject, message, locale)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(id, name, email, phone || null, subject, message, locale).run();

    if (!saved.success) {
      console.error('Could not store contact submission:', saved.error);
      return NextResponse.json({ status: 'save_failed' }, { status: 500 });
    }

    const env = await cloudflareEnv();
    const apiKey = env.RESEND_API_KEY?.trim();
    const recipient = env.CONTACT_EMAIL_TO?.trim();
    const sender = env.CONTACT_EMAIL_FROM?.trim();
    if (!apiKey || !recipient || !EMAIL_PATTERN.test(recipient) || !sender) {
      return NextResponse.json({ status: 'email_not_configured' }, { status: 202 });
    }

    try {
      const emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: sender,
          to: [recipient],
          reply_to: email,
          subject: `Website enquiry: ${subject}`,
          text: [
            'New enquiry from the Garwah Law Chamber portfolio.',
            '',
            `Name: ${name}`,
            `Email: ${email}`,
            `Phone: ${phone || 'Not provided'}`,
            `Language: ${locale}`,
            `Subject: ${subject}`,
            '',
            'Message:',
            message,
          ].join('\n'),
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!emailResponse.ok) {
        throw new Error(`Resend returned HTTP ${emailResponse.status}`);
      }
    } catch (error) {
      console.error('Could not send contact notification:', error);
      await updateEmailStatus(db, id, 'failed');
      return NextResponse.json({ status: 'email_failed' }, { status: 502 });
    }

    await updateEmailStatus(db, id, 'sent');
    return NextResponse.json({ status: 'sent' });
  } catch (error) {
    console.error('Contact submission failed:', error);
    return NextResponse.json({ status: 'save_failed' }, { status: 500 });
  }
}
