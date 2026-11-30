import type { Metadata } from 'next';
import { PortfolioExperience } from '@/components/PortfolioPages';

export const metadata: Metadata = {
  title: 'Senior Advocate Habib Ullah Garwah | Garwah Law Chambers',
  description: 'A family tribute to Senior Advocate Habib Ullah Garwah, father of Advocate High Court Maher Yasir Habib Garwah.',
};

export default function ExperiencePage() {
  return <PortfolioExperience />;
}
