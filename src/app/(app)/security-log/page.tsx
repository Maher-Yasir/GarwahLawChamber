'use client';

import { useEffect, useState } from 'react';

type SecurityEvent = {
  id: string;
  actor_id: string | null;
  actor_role: 'superadmin' | 'associate' | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  outcome: 'success' | 'denied' | 'failure';
  created_at: string;
};

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function SecurityLogPage() {
  const [events, setEvents] = useState<SecurityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadEvents() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/security-events', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json() as { data?: SecurityEvent[]; error?: string };
        if (!response.ok) throw new Error(result.error || 'Could not load the security audit log.');
        setEvents(result.data ?? []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load the security audit log.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadEvents();
    return () => controller.abort();
  }, [refreshKey]);

  return (
    <>
      <div className="bar-heading">
        <div>
          <h2>Security audit log</h2>
          <p className="mut">Append-only records of sign-ins and sensitive CRM changes.</p>
        </div>
        <button className="ghost sm" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <div className="note" role="alert"><b>Could not load the audit log.</b> {error}</div>}
      {!error && loading && <section className="pn">Loading security events…</section>}
      {!error && !loading && events.length === 0 && (
        <section className="pn">
          <h3>No security events yet</h3>
          <p className="mut">Events will appear after the audit-log migration is applied.</p>
        </section>
      )}
      {!error && !loading && events.length > 0 && (
        <div className="crm-enquiry-list">
          {events.map((event) => (
            <article className="pn crm-enquiry-card" key={event.id}>
              <header className="crm-enquiry-header">
                <div>
                  <h3>{event.action}</h3>
                  <p className="mut">
                    {event.actor_role ?? 'Unauthenticated'} · {event.actor_id ?? 'No account identified'}
                  </p>
                </div>
                <span className={`tag${event.outcome === 'success' ? ' dec' : ''}`}>{event.outcome}</span>
              </header>
              <footer className="crm-enquiry-meta">
                {event.target_type && <span>Target: {event.target_type} {event.target_id ?? ''}</span>}
                <time dateTime={event.created_at}>{formatTime(event.created_at)}</time>
              </footer>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
