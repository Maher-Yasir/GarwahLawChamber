'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import ChamberLogo from '@/components/ChamberLogo';
import { useStore } from '@/lib/store';

export type PortfolioLocale = 'en' | 'ur';

const PortfolioLocaleContext = createContext<PortfolioLocale>('en');

export function usePortfolioLocale() {
  return useContext(PortfolioLocaleContext);
}

const NAV_ITEMS = [
  { href: '/', label: { en: 'Home', ur: 'صفحہ اول' }, icon: 'home' },
  { href: '/about', label: { en: 'About', ur: 'تعارف' }, icon: 'about' },
  { href: '/blog', label: { en: 'Blog', ur: 'مضامین' }, icon: 'blog' },
  { href: '/contact', label: { en: 'Contact', ur: 'رابطہ' }, icon: 'contact' },
] as const;

function PortfolioNavIcon({ name }: { name: (typeof NAV_ITEMS)[number]['icon'] }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9.5V21h14V9.5M9 21v-7h6v7" /></>,
    about: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    blog: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /><path d="M8 7h8M8 11h8" /></>,
    contact: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.4Z" /></>,
  };

  return (
    <svg className="portfolio-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export default function PortfolioLayout({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<PortfolioLocale>('en');
  const { ready, authed, signOut } = useStore();
  const [crmAccessReady, setCrmAccessReady] = useState(false);
  const [crmSessionError, setCrmSessionError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const path = usePathname();

  useEffect(() => {
    if (!ready) return;
    let active = true;

    if (!authed) {
      setCrmAccessReady(true);
      setCrmSessionError('');
      return () => { active = false; };
    }

    setCrmAccessReady(false);
    setCrmSessionError('');
    signOut()
      .then(() => { if (active) setCrmAccessReady(true); })
      .catch((error: unknown) => {
        console.error('Unable to securely end the CRM session before showing the public portfolio.', error);
        if (active) {
          setCrmSessionError('Could not securely end the CRM session. Refresh this page to try again.');
        }
      });

    return () => { active = false; };
  }, [ready, authed, signOut]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [path]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    navRef.current?.querySelector('a')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <PortfolioLocaleContext.Provider value={locale}>
      <div className="portfolio" lang={locale} dir={locale === 'ur' ? 'rtl' : 'ltr'} data-theme="dark">
        <header className="portfolio-header">
          <button
            className="portfolio-menu-toggle"
            ref={menuButtonRef}
            type="button"
            aria-label={locale === 'ur'
              ? (mobileMenuOpen ? 'مینو بند کریں' : 'مینو کھولیں')
              : (mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu')}
            aria-expanded={mobileMenuOpen}
            aria-controls="portfolio-main-navigation"
            onClick={() => setMobileMenuOpen((isOpen) => !isOpen)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              {mobileMenuOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
          <Link className="portfolio-brand" href="/" aria-label="Garwah Law Chambers home">
            <ChamberLogo className="portfolio-mark portfolio-logo" />
            <span>
              <strong>Garwah Law Chambers</strong>
              <small>{locale === 'ur' ? 'وکالت · مشاورت · نمائندگی' : 'Advocacy · Counsel · Representation'}</small>
            </span>
          </Link>
          <nav
            id="portfolio-main-navigation"
            ref={navRef}
            className={`portfolio-nav${mobileMenuOpen ? ' mobile-open' : ''}`}
            aria-label={locale === 'ur' ? 'مرکزی نیویگیشن' : 'Main navigation'}
          >
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={path === item.href || (item.href !== '/' && path.startsWith(`${item.href}/`)) ? 'page' : undefined}
                onClick={() => setMobileMenuOpen(false)}
              >
                <PortfolioNavIcon name={item.icon} />
                {item.label[locale]}
              </Link>
            ))}
          </nav>
          <button
            className={`portfolio-menu-backdrop${mobileMenuOpen ? ' is-visible' : ''}`}
            type="button"
            aria-label={locale === 'ur' ? 'مینو بند کریں' : 'Close navigation menu'}
            aria-hidden={!mobileMenuOpen}
            tabIndex={mobileMenuOpen ? 0 : -1}
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="portfolio-header-actions">
            {crmSessionError && <span className="portfolio-session-error" role="alert">{crmSessionError}</span>}
            <button
              className="portfolio-language"
              type="button"
              aria-label={locale === 'ur' ? 'Switch language to English' : 'زبان اردو میں تبدیل کریں'}
              onClick={() => setLocale((current) => current === 'en' ? 'ur' : 'en')}
            >
              {locale === 'ur' ? 'English' : 'اردو'}
            </button>
            <Link
              className="portfolio-login"
              href="/login"
              aria-disabled={!crmAccessReady}
              tabIndex={crmAccessReady ? undefined : -1}
              onClick={(event) => { if (!crmAccessReady) event.preventDefault(); }}
            >
              {locale === 'ur' ? 'نجی سی آر ایم' : 'Private CRM'} <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>
        <main className="portfolio-main">{children}</main>
        <footer className="portfolio-footer">
          <Link className="portfolio-brand" href="/">
            <ChamberLogo className="portfolio-mark portfolio-logo" />
            <span>
              <strong>Garwah Law Chambers</strong>
              <small>Advocate High Court Maher Yasir Habib Garwah</small>
            </span>
          </Link>
          <span className="portfolio-footer-note">{locale === 'ur' ? 'وکیل کا عوامی تعارف' : 'Public advocate profile'}</span>
          <Link
            className="portfolio-footer-login"
            href="/login"
            aria-disabled={!crmAccessReady}
            tabIndex={crmAccessReady ? undefined : -1}
            onClick={(event) => { if (!crmAccessReady) event.preventDefault(); }}
          >
            {locale === 'ur' ? 'چیمبر تک نجی رسائی' : 'Private chamber access'} <span aria-hidden="true">↗</span>
          </Link>
        </footer>
      </div>
    </PortfolioLocaleContext.Provider>
  );
}
