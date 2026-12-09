import { NextResponse } from 'next/server';
import { cloudflareEnv, isLiveConfigured, serviceDb } from '@/lib/server-db';
import { checkRateLimit, rejectCrossOriginRequest } from '@/lib/rate-limit';
import { readJsonBody } from '@/lib/request-validation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type TurnstileResult = { success: boolean; hostname?: string; action?: string };

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\0/g, '').trim() : '';
}

export async function GET(req: Request) {
  const rateLimitResponse = await checkRateLimit(req, 'api');
  if (rateLimitResponse) return rateLimitResponse;
  try {
    const siteKey = (await cloudflareEnv()).TURNSTILE_SITE_KEY?.trim();
    if (!siteKey) {
      return NextResponse.json({ status: 'captcha_unavailable' }, { status: 503 });
    }
    return NextResponse.json(
      { siteKey },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('Could not load contact verification configuration:', error);
    return NextResponse.json({ status: 'captcha_unavailable' }, { status: 503 });
  }
}

async function verifyTurnstile(request: Request, token: string, secret: string): Promise<boolean> {
  const form = new URLSearchParams({
    secret,
    response: token,
    remoteip: request.headers.get('cf-connecting-ip')?.trim() ?? '',
  });
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Turnstile returned HTTP ${response.status}.`);
  const result = await response.json() as TurnstileResult;
  return result.success === true &&
    result.hostname === new URL(request.url).hostname &&
    result.action === 'contact';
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
  const rateLimitResponse = await checkRateLimit(req, 'public');
  if (rateLimitResponse) return rateLimitResponse;
  const originResponse = rejectCrossOriginRequest(req);
  if (originResponse) return originResponse;
  let turnstileEnv: CloudflareEnv;
  try {
    turnstileEnv = await cloudflareEnv();
  } catch (error) {
    console.error('Could not load contact verification configuration:', error);
    return NextResponse.json({ status: 'captcha_unavailable' }, { status: 503 });
  }
  const siteKey = turnstileEnv.TURNSTILE_SITE_KEY?.trim();
  const secretKey = turnstileEnv.TURNSTILE_SECRET_KEY?.trim();
  if (!siteKey || !secretKey) {
    return NextResponse.json({ status: 'captcha_unavailable' }, { status: 503 });
  }
  if (!(await isLiveConfigured())) {
    return NextResponse.json({ status: 'database_unavailable' }, { status: 503 });
  }

  const parsedBody = await readJsonBody(req, 16 * 1024);
  if (!parsedBody.ok) {
    return NextResponse.json(
      { status: parsedBody.reason === 'unreadable' ? 'request_failed' : 'invalid_input' },
      { status: parsedBody.reason === 'too_large' ? 413 : parsedBody.reason === 'unreadable' ? 500 : 400 },
    );
  }
  const rawBody = parsedBody.value;
  if (typeof rawBody !== 'object' || rawBody === null || Array.isArray(rawBody)) {
    return NextResponse.json({ status: 'invalid_input' }, { status: 400 });
  }

  const body = rawBody as Record<string, unknown>;
  const name = cleanText(body.name);
  const email = cleanText(body.email).toLowerCase();
  const phone = cleanText(body.phone);
  const subject = cleanText(body.subject).replace(/[\r\n]+/g, ' ');
  const message = cleanText(body.message);
  const captchaToken = typeof body.captchaToken === 'string' ? body.captchaToken.trim() : '';
  const locale = body.locale;

  if (
    name.length < 1 || name.length > 120 ||
    !EMAIL_PATTERN.test(email) || email.length > 254 ||
    phone.length > 40 ||
    subject.length < 1 || subject.length > 160 ||
    message.length < 1 || message.length > 5000 ||
    !captchaToken || captchaToken.length > 2048 ||
    (locale !== 'en' && locale !== 'ur')
  ) {
    return NextResponse.json({ status: 'invalid_input' }, { status: 400 });
  }

  try {
    if (!(await verifyTurnstile(req, captchaToken, secretKey))) {
      return NextResponse.json({ status: 'captcha_failed' }, { status: 403 });
    }
  } catch (error) {
    console.error('Contact verification failed:', error);
    return NextResponse.json({ status: 'captcha_unavailable' }, { status: 503 });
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
