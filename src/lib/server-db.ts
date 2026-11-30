import { getCloudflareContext } from '@opennextjs/cloudflare';

export async function cloudflareEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

export async function serviceDb(): Promise<D1Database> {
  const { DB } = await cloudflareEnv();
  if (!DB) throw new Error('Cloudflare D1 is not configured. Bind the DB database in wrangler.jsonc.');
  return DB;
}

export async function isLiveConfigured(): Promise<boolean> {
  const { DB, CASE_DOCUMENTS } = await cloudflareEnv();
  return process.env.NODE_ENV === 'production' && Boolean(DB && CASE_DOCUMENTS);
}
