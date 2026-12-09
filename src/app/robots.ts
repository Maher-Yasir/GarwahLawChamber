import type { MetadataRoute } from 'next';

const SITE_URL = 'https://garwahlawchamber.com';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/associates',
        '/cases',
        '/cause-list',
        '/dashboard',
        '/deletion-requests',
        '/enquiries',
        '/login',
        '/notifications',
        '/reminders',
        '/security-log',
        '/users',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
