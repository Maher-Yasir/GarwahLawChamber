import { notFound } from 'next/navigation';
import { PortfolioBlogPost } from '@/components/PortfolioPages';

const blogSlugs = [
  'prepare-for-a-legal-consultation',
  'organize-your-case-documents',
  'responding-to-a-legal-notice',
  'build-a-clear-document-timeline',
  'prepare-for-a-court-appearance',
];

export function generateStaticParams() {
  return blogSlugs.map((slug) => ({ slug }));
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!blogSlugs.includes(slug)) notFound();
  return <PortfolioBlogPost slug={slug} />;
}
