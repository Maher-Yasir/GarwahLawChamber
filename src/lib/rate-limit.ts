import { NextResponse } from 'next/server';
import { cloudflareEnv } from './server-db';

export type RateLimitGroup = 'auth' | 'public' | 'api' | 'upload';

export function rejectCrossOriginRequest(request: Request): NextResponse | null {
  const origin = request.headers.get('origin');
  if (!origin) return null;

  try {
    if (new URL(origin).origin === new URL(request.url).origin) return null;
  } catch {
    // Invalid Origin values are rejected below.
  }

  return NextResponse.json(
    { error: 'Cross-origin requests are not allowed.' },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function checkRateLimit(
  request: Request,
  group: RateLimitGroup,
  trustedKey?: string,
): Promise<NextResponse | null> {
  if (process.env.NODE_ENV !== 'production') return null;

  const clientIp = request.headers.get('cf-connecting-ip')?.trim();
  const rateLimitKey = trustedKey ?? clientIp;
  if (!rateLimitKey || rateLimitKey.length > 64 || /[\r\n]/.test(rateLimitKey)) {
    return NextResponse.json(
      { error: 'Request could not be verified.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const env = await cloudflareEnv();
    const limiter = {
      auth: env.AUTH_RATE_LIMITER,
      public: env.PUBLIC_RATE_LIMITER,
      api: env.API_RATE_LIMITER,
      upload: env.UPLOAD_RATE_LIMITER,
    }[group];

    if (!limiter) {
      console.error(`Cloudflare ${group} rate limiter is not configured.`);
      return NextResponse.json(
        { error: 'Request protection is temporarily unavailable.' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { success } = await limiter.limit({ key: rateLimitKey });
    if (!success) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again shortly.' },
        {
          status: 429,
          headers: {
            'Retry-After': '60',
            'Cache-Control': 'no-store',
          },
        },
      );
    }
  } catch (error) {
    console.error(`Could not check the Cloudflare ${group} rate limit:`, error);
    return NextResponse.json(
      { error: 'Request protection is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  return null;
}
