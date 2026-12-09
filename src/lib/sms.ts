// The only file that talks to the SMS gateway. Swap providers by editing this file.
// Env: SMS_API_URL, SMS_API_KEY, SMS_SENDER_ID (e.g. "GARWAH LAW")
//
// Every Pakistani gateway (SendPK, Robo SMS, Zong, ...) has its own request format.
// The request below is a generic placeholder: replace the URL, field names and
// auth header with the ones from the chosen provider's API documentation.
import { cloudflareEnv } from './server-db';

export function normalizePk(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.startsWith('92')) return d; // 923001234567
  if (d.startsWith('0')) return '92' + d.slice(1); // 03001234567 -> 923001234567
  return d;
}

export async function sendSms(phone: string, text: string): Promise<string> {
  const { SMS_API_URL, SMS_API_KEY, SMS_SENDER_ID } = await cloudflareEnv();
  if (!SMS_API_URL || !SMS_API_KEY || !SMS_SENDER_ID) {
    throw new Error('SMS gateway settings are not configured.');
  }
  let gatewayUrl: URL;
  try {
    gatewayUrl = new URL(SMS_API_URL);
  } catch {
    throw new Error('SMS gateway URL is invalid.');
  }
  if (gatewayUrl.protocol !== 'https:' || gatewayUrl.username || gatewayUrl.password) {
    throw new Error('SMS gateway URL must use HTTPS and cannot include credentials.');
  }

  const res = await fetch(gatewayUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SMS_API_KEY}`,
    },
    body: JSON.stringify({
      sender: SMS_SENDER_ID,
      to: normalizePk(phone),
      message: text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const response = (await res.text()).slice(0, 500);
  if (!res.ok) throw new Error(`SMS provider returned HTTP ${res.status}: ${response}`);
  return `${res.status} ${response}`;
}
