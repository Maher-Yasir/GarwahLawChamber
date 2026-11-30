import { ReactNode } from 'react';
import PortfolioLayout from '@/components/PortfolioLayout';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <PortfolioLayout>{children}</PortfolioLayout>;
}
