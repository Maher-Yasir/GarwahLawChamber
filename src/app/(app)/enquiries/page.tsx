'use client';

import { useEffect, useState } from 'react';

type ContactEnquiry = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  locale: 'en' | 'ur';
  email_status: 'pending' | 'sent' | 'failed';
  created_at: string;
};

function formatReceivedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadEnquiries() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/enquiries', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json() as { data?: ContactEnquiry[]; error?: string };
        if (!response.ok) throw new Error(result.error || 'Could not load enquiries.');
        setEnquiries(result.data ?? []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load enquiries.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadEnquiries();
    return () => controller.abort();
  }, [refreshKey]);

  return (
    <>
      <div className="bar-heading">
        <div>
          <h2>Website enquiries</h2>
          <p className="mut">Only the Super Admin can view public contact-form submissions.</p>
        </div>
        <button className="ghost sm" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && (
        <div className="note" role="alert">
          <b>Could not load enquiries.</b> {error}
        </div>
      )}

      {!error && loading && <section className="pn">Loading enquiries…</section>}

      {!error && !loading && enquiries.length === 0 && (
        <section className="pn">
          <h3>No enquiries yet</h3>
          <p className="mut">New submissions from the public contact form will appear here.</p>
        </section>
      )}

      {!error && !loading && enquiries.length > 0 && (
        <>
          <p className="mut">Showing the latest {enquiries.length} {enquiries.length === 1 ? 'enquiry' : 'enquiries'}.</p>
          <div className="crm-enquiry-list">
            {enquiries.map((enquiry) => (
              <article className="pn crm-enquiry-card" key={enquiry.id}>
                <header className="crm-enquiry-header">
                  <div>
                    <h3>{enquiry.subject}</h3>
                    <p className="mut">{enquiry.name} · <a href={`mailto:${encodeURIComponent(enquiry.email)}`}>{enquiry.email}</a></p>
                  </div>
                  <span className={`tag${enquiry.email_status === 'sent' ? ' dec' : ''}`}>
                    {enquiry.email_status === 'sent' ? 'Email sent' : enquiry.email_status === 'failed' ? 'Email failed' : 'Email pending'}
                  </span>
                </header>
                <p className="crm-enquiry-message">{enquiry.message}</p>
                <footer className="crm-enquiry-meta">
                  {enquiry.phone && <span>Phone: {enquiry.phone}</span>}
                  <span>{enquiry.locale === 'ur' ? 'Urdu' : 'English'}</span>
                  <time dateTime={enquiry.created_at}>{formatReceivedAt(enquiry.created_at)}</time>
                </footer>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
