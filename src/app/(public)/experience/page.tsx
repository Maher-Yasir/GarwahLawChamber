import type { Metadata } from 'next';
import { PortfolioExperience } from '@/components/PortfolioPages';

export const metadata: Metadata = {
  title: 'Experience | Maher Habib Ullah & Maher Yasir Garwanh | Garwah Law Chambers',
  description: 'Explore two generations at Garwah Law Chambers: founder Maher Habib Ullah Garwanh’s experience and awards, and Advocate High Court Maher Yasir Habib Garwanh’s career.',
};

export default function ExperiencePage() {
  return <PortfolioExperience />;
}
