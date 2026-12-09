import type { MetadataRoute } from 'next';
import { PUBLIC_BLOG_SLUGS } from '@/lib/blog-slugs';

const SITE_URL = 'https://garwahlawchamber.com';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: 'monthly', priority: 1 },
    { url: `${SITE_URL}/about`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/experience`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/contact`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/blog`, changeFrequency: 'weekly', priority: 0.8 },
    ...PUBLIC_BLOG_SLUGS.map((slug) => ({
      url: `${SITE_URL}/blog/${slug}`,
      changeFrequency: 'yearly' as const,
      priority: 0.6,
    })),
  ];
}
