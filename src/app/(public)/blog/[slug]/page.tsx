import { notFound } from 'next/navigation';
import { PortfolioBlogPost } from '@/components/PortfolioPages';
import { PUBLIC_BLOG_SLUGS } from '@/lib/blog-slugs';

export function generateStaticParams() {
  return PUBLIC_BLOG_SLUGS.map((slug) => ({ slug }));
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!PUBLIC_BLOG_SLUGS.includes(slug)) notFound();
  return <PortfolioBlogPost slug={slug} />;
}
