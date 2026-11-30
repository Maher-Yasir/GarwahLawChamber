'use client';

import { useEffect, useState } from 'react';
import { useStore } from '@/lib/store';

type DeletionRequest = {
  id: string;
  target_type: 'case' | 'document';
  target_label: string;
  requester_name: string;
  reason: string | null;
  requested_at: string;
};

function formatRequestedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function DeletionRequestsPage() {
  const { scheduleUndoableAction, toast } = useStore();
  const [requests, setRequests] = useState<DeletionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRequests() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/deletion-requests', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json() as { data?: DeletionRequest[]; error?: string };
        if (!response.ok) throw new Error(result.error || 'Could not load deletion requests.');
        setRequests(result.data ?? []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load deletion requests.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadRequests();
    return () => controller.abort();
  }, [refreshKey]);

  async function submitDecision(request: DeletionRequest, decision: 'approve' | 'reject') {
    const response = await fetch('/api/deletion-requests', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: request.id, decision }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error || 'Could not review this request.');
  }

  function restoreRequest(request: DeletionRequest, index: number) {
    setRequests((current) => {
      if (current.some((item) => item.id === request.id)) return current;
      const restored = [...current];
      restored.splice(Math.min(index, restored.length), 0, request);
      return restored;
    });
  }

  async function reviewRequest(request: DeletionRequest, decision: 'approve' | 'reject') {
    const isCaseApproval = decision === 'approve' && request.target_type === 'case';
    const action = decision === 'approve'
      ? isCaseApproval ? 'approve deletion of' : 'permanently delete'
      : 'reject';
    const detail = isCaseApproval
      ? 'You will have 5 seconds to undo before the case and all attached documents are permanently removed.'
      : request.target_type === 'case'
        ? 'This will also permanently remove all documents attached to the case.'
        : 'The document will be permanently removed from secure storage.';
    if (!window.confirm(`Are you sure you want to ${action} "${request.target_label}"? ${detail}`)) return;

    setBusyId(request.id);
    setError('');
    if (isCaseApproval) {
      const requestIndex = requests.findIndex((item) => item.id === request.id);
      const scheduled = scheduleUndoableAction(
        `"${request.target_label}" will be permanently deleted in 5 seconds.`,
        () => {
          void (async () => {
            try {
              await submitDecision(request, decision);
              toast('Case and its documents permanently deleted.');
            } catch (reviewError) {
              restoreRequest(request, requestIndex);
              const message = reviewError instanceof Error ? reviewError.message : 'Could not review this request.';
              setError(message);
              toast(message);
            }
          })();
        },
        () => {
          restoreRequest(request, requestIndex);
          toast('Case deletion cancelled.');
        },
      );
      if (scheduled) setRequests((current) => current.filter((item) => item.id !== request.id));
      setBusyId('');
      return;
    }

    try {
      await submitDecision(request, decision);
      setRequests((current) => current.filter((item) => item.id !== request.id));
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Could not review this request.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <div className="bar-heading">
        <div>
          <h2>Deletion requests</h2>
          <p className="mut">Only the Super Admin can approve or reject case and document deletions.</p>
        </div>
        <button className="ghost sm" onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <div className="note" role="alert">{error}</div>}
      {!error && loading && <section className="pn">Loading deletion requests…</section>}
      {!error && !loading && requests.length === 0 && (
        <section className="pn">
          <h3>No pending requests</h3>
          <p className="mut">New requests from assigned case users will appear here.</p>
        </section>
      )}

      {!error && !loading && requests.length > 0 && (
        <div className="crm-enquiry-list">
          {requests.map((request) => (
            <article className="pn crm-enquiry-card" key={request.id}>
              <header className="crm-enquiry-header">
                <div>
                  <span className="tag">{request.target_type === 'case' ? 'Case deletion' : 'Document deletion'}</span>
                  <h3>{request.target_label}</h3>
                  <p className="mut">Requested by {request.requester_name} · {formatRequestedAt(request.requested_at)}</p>
                  {request.reason && <p className="mut">Reason: {request.reason}</p>}
                </div>
              </header>
              <div className="crm-delete-actions">
                <button
                  type="button"
                  className="dng"
                  disabled={busyId === request.id}
                  onClick={() => void reviewRequest(request, 'reject')}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="pri"
                  disabled={busyId === request.id}
                  onClick={() => void reviewRequest(request, 'approve')}
                >
                  {busyId === request.id ? 'Please wait…' : 'Approve & delete'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
