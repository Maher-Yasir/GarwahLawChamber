import type { Metadata } from 'next';
import { PortfolioExperience } from '@/components/PortfolioPages';

export const metadata: Metadata = {
  title: 'Founder & Senior Advocate Maher Habib Ullah Garwanh | Garwah Law Chambers',
  description: 'Founder of Garwah Law Chambers in 1977, recognized for criminal-trial advocacy, and father of second-generation Advocate High Court Maher Yasir Habib Garwanh.',
};

export default function ExperiencePage() {
  return <PortfolioExperience />;
}
