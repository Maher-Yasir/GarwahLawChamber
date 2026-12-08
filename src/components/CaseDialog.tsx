'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { Bar, BARS, Case, CASE_TYPES, OUTCOMES, STAGES, blankCase } from '@/lib/types';
import { today } from '@/lib/dates';
import { useStore } from '@/lib/store';
import { LIVE } from '@/lib/backend';
import { extractDistrict } from '@/lib/dsj-districts';
import DsjLink from './DsjLink';

export default function CaseDialog() {
  const { dlg, closeCase, openCase } = useStore();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (dlg.open && !d.open) d.showModal();
    if (!dlg.open && d.open) d.close();
  }, [dlg.open]);

  return (
    <dialog ref={ref} className="case-dialog" onClose={closeCase}>
      {dlg.open && dlg.mode === 'view' && dlg.c
        ? <CaseDetails caseData={dlg.c} onEdit={() => openCase(dlg.c)} onClose={closeCase} />
        : dlg.open && <CaseForm key={dlg.c?.id || 'new'} initial={dlg.c} />}
    </dialog>
  );
}

function CaseDetails({ caseData, onEdit, onClose }: { caseData: Case; onEdit(): void; onClose(): void }) {
  const { currentUser } = useStore();
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const stage = caseData.stage === 'Other' && caseData.stageOther ? caseData.stageOther : caseData.stage;
  const isAssociate = currentUser?.role === 'associate';
  return (
    <div className="case-details">
      <header className="case-details-header">
        <div>
          <p className="sm mut">CASE REPORT</p>
          <h2>{caseData.title}</h2>
        </div>
        <div className="case-details-actions">
          <button type="button" className="ghost sm" onClick={onEdit}>Edit case</button>
          <button type="button" className="ghost sm" onClick={onClose}>Close</button>
        </div>
      </header>

      <dl className="case-details-summary">
        <div><dt>Case number</dt><dd>{caseData.caseNo || 'Not set'}</dd></div>
        <div><dt>Court</dt><dd>{caseData.court || 'Not set'}</dd></div>
        <div><dt>Status</dt><dd>{caseData.status === 'decided' ? caseData.outcome || 'Decided' : 'Active'}</dd></div>
        <div><dt>Stage</dt><dd>{stage || 'Not set'}</dd></div>
        <div><dt>Client</dt><dd>{caseData.clientName || 'Not set'}</dd></div>
        <div><dt>{caseData.status === 'decided' ? 'Decision date' : 'Next hearing'}</dt>
          <dd>{caseData.status === 'decided' ? caseData.decidedOn || 'Not set' : caseData.next || 'Not set'}</dd>
        </div>
      </dl>

      <CaseDocuments
        caseId={caseData.id}
        isAssociate={isAssociate}
        onActivity={() => setHistoryRefreshKey((key) => key + 1)}
      />
      <CaseHistory caseId={caseData.id} refreshKey={historyRefreshKey} />
    </div>
  );
}

function CaseForm({ initial }: { initial: Case | null }) {
  const { assoc, saveCase, deleteCase, closeCase, toast, currentUser, selectedBar } = useStore();
  const [savedCase, setSavedCase] = useState<Case | null>(initial);
  const isNew = !savedCase;
  const isAssociate = currentUser?.role === 'associate';
  const newCaseFilesRef = useRef<HTMLInputElement>(null);

  const [f, setF] = useState<Case>(() => {
    if (initial) {
      return {
        ...initial,
        typeOther: initial.typeOther ?? '',
        bar: initial.bar ?? selectedBar,
        stageOther: initial.stageOther ?? '',
        codeStation: initial.codeStation ?? '',
        district: initial.district ?? '',
        tehsil: initial.tehsil ?? '',
      };
    }
    const b = blankCase(selectedBar);
    if (isAssociate && currentUser.associateId) {
      b.assoc = [currentUser.associateId];
    }
    return b;
  });

  const [armed, setArmed] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [documentRefreshKey, setDocumentRefreshKey] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const set = <K extends keyof Case>(k: K, v: Case[K]) => setF((p) => ({ ...p, [k]: v }));

  function setStatus(s: Case['status']) {
    setF((p) => ({
      ...p,
      status: s,
      decidedOn: s === 'decided' ? p.decidedOn || today() : p.decidedOn,
      outcome: s === 'decided' ? p.outcome || OUTCOMES[0] : p.outcome,
    }));
  }

  function toggleAssoc(id: string) {
    if (isAssociate && currentUser?.associateId === id) {
      toast('You cannot remove yourself from your authorized case.');
      return;
    }
    set('assoc', f.assoc.includes(id) ? f.assoc.filter((x) => x !== id) : [...f.assoc, id]);
  }

  async function requestCaseDeletion() {
    if (!window.confirm(`Ask the Super Admin to delete "${f.title}"? The case will remain until approved.`)) return;
    try {
      const response = await fetch('/api/deletion-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: 'case', caseId: f.id }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || 'Could not request case deletion.');
      toast('Deletion request sent to the Super Admin.');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not request case deletion.');
    }
  }

  async function uploadSelectedFiles(caseId: string, files: File[]) {
    setUploadError('');
    let uploaded = 0;
    const warnings: string[] = [];

    try {
      for (const file of files) {
        const body = new FormData();
        body.append('file', file);
        const response = await fetch(`/api/cases/${caseId}/documents`, { method: 'POST', body });
        const result = await response.json() as { data?: CaseDocument[]; error?: string; warning?: string };
        if (!response.ok) throw new Error(result.error || `Could not upload ${file.name}.`);
        uploaded += result.data?.length ?? 1;
        if (result.warning) warnings.push(result.warning);
      }

      setSelectedFiles([]);
      setDocumentRefreshKey((key) => key + 1);
      toast(warnings[0] || `${uploaded} document(s) added to the case.`);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not upload the selected files.';
      setSelectedFiles(files.slice(uploaded));
      setUploadError(uploaded
        ? `${uploaded} file(s) uploaded. ${message} Retry the remaining files below.`
        : message);
      setDocumentRefreshKey((key) => key + 1);
      toast(uploaded ? `${uploaded} file(s) uploaded. ${message}` : message);
      return false;
    }
  }

  function validateSelectedFiles(files: File[]) {
    if (files.length > MAX_CASE_DOCUMENTS) return `Add no more than ${MAX_CASE_DOCUMENTS} files at a time.`;
    if (files.some((file) => file.size > MAX_CASE_DOCUMENT_SIZE)) return 'Each file must be 20 MiB or smaller.';
    if (files.reduce((total, file) => total + file.size, 0) > MAX_CASE_DOCUMENT_TOTAL_SIZE) {
      return 'The total size for one upload must be 100 MiB or smaller.';
    }
    return '';
  }

  async function retrySelectedFiles() {
    if (!f.id || !selectedFiles.length || isSaving) return;
    setIsSaving(true);
    try {
      await uploadSelectedFiles(f.id, selectedFiles);
    } finally {
      setIsSaving(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.title.trim()) { toast('Enter the case title'); return; }
    const fileError = validateSelectedFiles(selectedFiles);
    if (fileError) { toast(fileError); return; }
    const c: Case = { ...f };
    if (c.status === 'decided') c.next = '';
    else { c.decidedOn = ''; c.outcome = ''; }
    setIsSaving(true);
    try {
      const saved = await saveCase(c, { keepOpen: true });
      if (!saved) return;

      setSavedCase(saved);
      setF(saved);
      if (newCaseFilesRef.current) newCaseFilesRef.current.value = '';
      if (selectedFiles.length && !(await uploadSelectedFiles(saved.id, selectedFiles))) return;
      closeCase();
    } finally {
      setIsSaving(false);
    }
  }

  const input = (label: string, k: keyof Case, type = 'text', ph = '') => (
    <label>{label}
      <input type={type} value={String(f[k] ?? '')} placeholder={ph} onChange={(e) => set(k, e.target.value as never)} />
    </label>
  );
  const select = (label: string, k: keyof Case, options: string[]) => (
    <label>{label}
      <select value={String(f[k] ?? '')} onChange={(e) => set(k, e.target.value as never)}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );

  return (
    <form onSubmit={submit} id="cf">

      {/* ── Header row: title + stage pill + close button ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 18 }}>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0 }}>{isNew ? 'Add case' : 'Edit case'}</h2>
        </div>
        {/* Stage quick-select */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <label style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--mut)' }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            Stage
            <select
              value={f.stage}
              onChange={(e) => set('stage', e.target.value)}
              style={{
                margin: 0,
                padding: '4px 8px',
                fontSize: 12,
                fontWeight: 600,
                border: '1px solid rgba(0,0,0,0.18)',
                borderRadius: 5,
                background: 'var(--card)',
                color: 'var(--ink)',
                cursor: 'pointer',
                minWidth: 130,
              }}
            >
              {STAGES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          {/* Close × button */}
          <button
            type="button"
            onClick={closeCase}
            title="Close"
            disabled={isSaving}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 32, height: 32, flexShrink: 0,
              background: 'none', border: '1px solid rgba(0,0,0,0.14)',
              borderRadius: 6, cursor: 'pointer', color: 'var(--mut)',
              fontSize: 18, lineHeight: 1, transition: 'all 0.15s',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLButtonElement).style.background = 'var(--ink)';
              (e.currentTarget as HTMLButtonElement).style.color = 'var(--card)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLButtonElement).style.background = 'none';
              (e.currentTarget as HTMLButtonElement).style.color = 'var(--mut)';
            }}
          >
            ×
          </button>
        </div>
      </div>

      {/* "Other" free-text field for stage */}
      {f.stage === 'Other' && (
        <label style={{ marginBottom: 14 }}>
          Specify case stage
          <input
            type="text"
            value={f.stageOther ?? ''}
            placeholder="Enter stage description…"
            onChange={(e) => set('stageOther', e.target.value)}
          />
        </label>
      )}

      {/* Case title */}
      {input('Case title', 'title', 'text', 'State v/s ...')}

      {/* Bar + Case no. */}
      <div className="g2">
        <label>Bar / city
          <select value={f.bar} onChange={(e) => set('bar', e.target.value as Bar)}>
            {BARS.map((bar) => <option key={bar}>{bar}</option>)}
          </select>
        </label>
        {input('Case no.', 'caseNo')}
      </div>

      {/* Court */}
      {input('Court', 'court')}

      {/* DSJ link (existing cases only) */}
      {!isNew && f.caseNo && (
        <div style={{ marginBottom: 14, marginTop: -6 }}>
          <DsjLink
            caseNo={f.caseNo}
            court={f.court}
            variant="full"
            onCopied={() => {
              const d = extractDistrict(f.court || '');
              toast(d
                ? `Copied ${f.caseNo} — Select "${d}" on DSJ, then paste`
                : `Case no. ${f.caseNo} copied — paste it in the DSJ search box`
              );
            }}
          />
        </div>
      )}

      {/* Client name + phone */}
      <div className="g2">{input('Client name', 'clientName')}{input('Client phone', 'clientPhone', 'tel', '03xx xxxxxxx')}</div>

      {/* Opposing + Case type */}
      <div className="g2">
        {input('Opposing party', 'opposing')}
        <label>Case type
          <select value={f.type} onChange={(e) => set('type', e.target.value)}>
            {CASE_TYPES.map((o) => <option key={o}>{o}</option>)}
          </select>
        </label>
      </div>

      {/* "Other" free-text field for case type */}
      {f.type === 'Other' && (
        <label>Specify case type
          <input
            type="text"
            value={f.typeOther ?? ''}
            placeholder="Enter case type…"
            onChange={(e) => set('typeOther', e.target.value)}
          />
        </label>
      )}

      {/* District + Tehsil */}
      <div className="g2">{input('District', 'district', 'text', 'e.g. Multan')}{input('Tehsil', 'tehsil', 'text', 'e.g. Multan City')}</div>

      {/* FIR no. + Police Station + Code Station */}
      <div className="g2">{input('FIR no.', 'fir')}{input('Police station', 'station')}</div>
      {input('Station code', 'codeStation', 'text', 'e.g. MLT-01')}

      {/* Sections */}
      {input('Sections', 'sections')}

      {/* Status row (stage moved to header) */}
      <label>Status
        <select value={f.status} onChange={(e) => setStatus(e.target.value as Case['status'])}>
          <option value="active">Active</option>
          <option value="decided">Decided</option>
        </select>
      </label>

      {f.status === 'active'
        ? input('Next hearing', 'next', 'date')
        : <div className="g2">{input('Decision date', 'decidedOn', 'date')}{select('Outcome', 'outcome', OUTCOMES)}</div>}

      {/* Associates */}
      <fieldset>
        <legend className="sm mut">Associates on this case</legend>
        {assoc.length === 0 && <small>Add associates first.</small>}
        {assoc.map((a) => (
          <label key={a.id} className="ck">
            <input
              type="checkbox"
              checked={f.assoc.includes(a.id)}
              disabled={isAssociate && currentUser?.associateId === a.id}
              onChange={() => toggleAssoc(a.id)}
            />
            {a.name}
            {isAssociate && currentUser?.associateId === a.id && ' (You)'}
          </label>
        ))}
      </fieldset>

      {isNew ? (
        <fieldset className="case-documents">
          <legend className="sm mut">Case images and documents</legend>
          {!LIVE ? (
            <p className="sm mut">Configure Cloudflare D1 and the private R2 document bucket to attach case files. Demo mode never stores legal documents.</p>
          ) : (
            <>
              <div className="case-document-upload">
                <input
                  ref={newCaseFilesRef}
                  className="case-document-input"
                  type="file"
                  multiple
                  accept={CASE_DOCUMENT_ACCEPT}
                  onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []))}
                  aria-label="Choose case images and documents from gallery"
                />
                <button
                  type="button"
                  className="ghost sm"
                  onClick={() => newCaseFilesRef.current?.click()}
                  disabled={isSaving}
                >
                  Choose from gallery
                </button>
              </div>
              {selectedFiles.length > 0 && (
                <ul className="case-selected-files">
                  {selectedFiles.map((file, index) => (
                    <li key={`${file.name}-${index}`}>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MiB</li>
                  ))}
                </ul>
              )}
              <p className="sm mut">
                Choose images, videos, PDFs, Word, or Excel files before saving. Up to 10 files (20 MiB each; 100 MiB total) are uploaded to private case storage after the case is saved.
              </p>
            </>
          )}
        </fieldset>
      ) : (
        <>
          {selectedFiles.length > 0 && (
            <fieldset className="case-documents">
              <legend className="sm mut">Files waiting to upload</legend>
              <ul className="case-selected-files">
                {selectedFiles.map((file, index) => (
                  <li key={`${file.name}-${index}`}>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MiB</li>
                ))}
              </ul>
              {uploadError && <p className="case-documents-error" role="alert">{uploadError}</p>}
              <button type="button" className="pri sm" onClick={() => void retrySelectedFiles()} disabled={isSaving}>
                {isSaving ? 'Uploading…' : 'Retry remaining uploads'}
              </button>
            </fieldset>
          )}
          <CaseDocuments key={documentRefreshKey} caseId={f.id} isAssociate={isAssociate} />
        </>
      )}

      {/* Action buttons */}
      <div className="act">
        {!isNew && !isAssociate && (
          <button
            type="button"
            className="dng"
            onClick={() => {
              if (!armed) {
                setArmed(true);
                return;
              }
              if (window.confirm(`Delete "${f.title}" and all its documents? You can undo for 5 seconds before permanent deletion.`)) {
                void deleteCase(f.id);
              }
            }}
          >
            {armed ? 'Tap again to delete' : 'Delete case'}
          </button>
        )}
        {!isNew && isAssociate && (
          <button type="button" className="dng" onClick={() => void requestCaseDeletion()}>
            Request case deletion
          </button>
        )}
        <span />
        <button type="button" className="ghost" onClick={closeCase} disabled={isSaving}>Cancel</button>
        <button className="pri" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save case'}</button>
      </div>
    </form>
  );
}

type CaseDocument = {
  id: string;
  file_name: string;
  content_type: string;
  file_size: number;
  created_at: string;
};

type CaseActivity = {
  id: string;
  event_type: string;
  summary: string;
  actor_name: string;
  created_at: string;
};

const MAX_CASE_DOCUMENTS = 10;
const MAX_CASE_DOCUMENT_SIZE = 20 * 1024 * 1024;
const MAX_CASE_DOCUMENT_TOTAL_SIZE = 100 * 1024 * 1024;
const CASE_DOCUMENT_ACCEPT = 'image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx';

function CaseHistory({ caseId, refreshKey: externalRefreshKey }: { caseId: string; refreshKey: number }) {
  const [activity, setActivity] = useState<CaseActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [manualRefreshKey, setManualRefreshKey] = useState(0);

  useEffect(() => {
    if (!LIVE) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    async function loadHistory() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`/api/cases/${caseId}/history`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json() as { data?: CaseActivity[]; error?: string };
        if (!response.ok) throw new Error(result.error || 'Could not load case history.');
        setActivity(result.data ?? []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load case history.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadHistory();
    return () => controller.abort();
  }, [caseId, externalRefreshKey, manualRefreshKey]);

  return (
    <section className="case-history" aria-labelledby="case-history-heading">
      <div className="case-history-heading">
        <div>
          <h3 id="case-history-heading">Case history</h3>
          <p className="sm mut">Case updates, document activity, and deletion decisions.</p>
        </div>
        <button type="button" className="ghost sm" onClick={() => setManualRefreshKey((key) => key + 1)} disabled={loading || !LIVE}>
          Refresh
        </button>
      </div>
      {!LIVE && <p className="sm mut">Case history requires the Cloudflare CRM database.</p>}
      {LIVE && loading && <p className="sm mut">Loading case history…</p>}
      {LIVE && error && <p className="case-documents-error" role="alert">{error}</p>}
      {LIVE && !loading && !error && activity.length === 0 && (
        <p className="sm mut">No activity has been recorded for this case yet.</p>
      )}
      {LIVE && activity.length > 0 && (
        <ol className="case-history-list">
          {activity.map((item) => (
            <li key={item.id}>
              <span className="case-history-marker" aria-hidden="true" />
              <div>
                <p>{item.summary}</p>
                <small>{item.actor_name} · {new Date(item.created_at).toLocaleString()}</small>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function CaseDocuments({
  caseId,
  isAssociate,
  onActivity,
}: {
  caseId: string;
  isAssociate: boolean;
  onActivity?: () => void;
}) {
  const { toast } = useStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<CaseDocument[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!LIVE) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    async function loadDocuments() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch(`/api/cases/${caseId}/documents`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const result = await response.json() as { data?: CaseDocument[]; error?: string };
        if (!response.ok) throw new Error(result.error || 'Could not load case documents.');
        setDocuments(result.data ?? []);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Could not load case documents.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadDocuments();
    return () => controller.abort();
  }, [caseId, refreshKey]);

  async function uploadDocument() {
    if (!selectedFiles.length) {
      toast('Choose one or more files first.');
      return;
    }
    if (selectedFiles.length > 10) {
      toast('Add no more than 10 files at a time.');
      return;
    }
    if (selectedFiles.some((file) => file.size > 20 * 1024 * 1024)) {
      toast('Each file must be 20 MiB or smaller.');
      return;
    }
    if (selectedFiles.reduce((total, file) => total + file.size, 0) > 100 * 1024 * 1024) {
      toast('The total size for one upload must be 100 MiB or smaller.');
      return;
    }

    setBusy(true);
    let uploaded = 0;
    const warnings: string[] = [];
    try {
      for (const file of selectedFiles) {
        const body = new FormData();
        body.append('file', file);
        const response = await fetch(`/api/cases/${caseId}/documents`, { method: 'POST', body });
        const result = await response.json() as { data?: CaseDocument[]; error?: string; warning?: string };
        if (!response.ok) throw new Error(result.error || `Could not upload ${file.name}.`);
        uploaded += result.data?.length ?? 1;
        if (result.warning) warnings.push(result.warning);
      }

      setSelectedFiles([]);
      if (inputRef.current) inputRef.current.value = '';
      setRefreshKey((key) => key + 1);
      onActivity?.();
      toast(warnings[0] || `${uploaded} document(s) added to the case.`);
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : 'Could not upload the document.';
      if (uploaded > 0) {
        setSelectedFiles(selectedFiles.slice(uploaded));
        if (inputRef.current) inputRef.current.value = '';
        setRefreshKey((key) => key + 1);
        onActivity?.();
        toast(`${uploaded} document(s) uploaded. ${message}`);
      } else {
        toast(message);
      }
    } finally {
      setBusy(false);
    }
  }

  function openDocument(documentId: string) {
    const previewWindow = window.open(`/api/cases/${caseId}/documents/${documentId}`, '_blank');
    if (!previewWindow) {
      toast('Allow pop-ups to open this document.');
      return;
    }
    previewWindow.opener = null;
  }

  function exportDocument(documentId: string) {
    window.location.assign(`/api/cases/${caseId}/documents/${documentId}?download=1`);
  }

  async function removeDocument(document: CaseDocument) {
    const action = isAssociate ? 'Request Super Admin approval to delete' : 'Permanently delete';
    if (!window.confirm(`${action} "${document.file_name}"?`)) return;

    setBusy(true);
    try {
      const response = isAssociate
        ? await fetch('/api/deletion-requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetType: 'document', caseId, documentId: document.id }),
        })
        : await fetch(`/api/cases/${caseId}/documents/${document.id}`, { method: 'DELETE' });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || 'Could not process the document deletion.');

      if (isAssociate) {
        onActivity?.();
        toast('Deletion request sent to the Super Admin.');
      } else {
        setRefreshKey((key) => key + 1);
        onActivity?.();
        toast('Document deleted.');
      }
    } catch (deleteError) {
      toast(deleteError instanceof Error ? deleteError.message : 'Could not process the document deletion.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="case-documents">
      <legend className="sm mut">Case images and documents</legend>
      {!LIVE ? (
        <>
          <button type="button" className="ghost sm" disabled>Add images/documents from gallery</button>
          <p className="sm mut">Configure Cloudflare D1 and the private R2 document bucket to upload or export files. Demo mode never stores legal documents.</p>
        </>
      ) : (
        <>
          <div className="case-document-upload">
            <input
              ref={inputRef}
              className="case-document-input"
              type="file"
              multiple
              accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx"
              onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []))}
              aria-label="Choose case documents or media from gallery"
            />
            <button
              type="button"
              className="ghost sm"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
            >
              Add images/documents from gallery
            </button>
            <button type="button" className="pri sm" onClick={() => void uploadDocument()} disabled={busy || !selectedFiles.length}>
              {busy ? 'Uploading…' : 'Upload selected'}
            </button>
          </div>
          {selectedFiles.length > 0 && (
            <ul className="case-selected-files">
              {selectedFiles.map((file, index) => (
                <li key={`${file.name}-${index}`}>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MiB</li>
              ))}
            </ul>
          )}
          <p className="sm mut">
            Images (JPEG, PNG, GIF, WebP, AVIF, HEIC/HEIF, BMP, TIFF), videos (MP4, MOV, WebM, M4V, 3GP, AVI, MKV), PDF, Word, or Excel.
            Select up to 10 files (20 MiB each; 100 MiB total). Files upload one at a time.
          </p>
          {error && <p className="case-documents-error" role="alert">{error}</p>}
          {loading && <p className="sm mut">Loading documents…</p>}
          {!loading && !error && documents.length === 0 && <p className="sm mut">No documents attached to this case.</p>}
          {!loading && documents.length > 0 && (
            <ul className="case-document-list">
              {documents.map((document) => (
                <li key={document.id}>
                  <div className="case-document-info">
                    <strong>{document.file_name}</strong>
                    <small>{(document.file_size / (1024 * 1024)).toFixed(2)} MB · {new Date(document.created_at).toLocaleDateString()}</small>
                  </div>
                  <div className="case-document-actions">
                    {(document.content_type.startsWith('image/') ||
                      document.content_type.startsWith('video/') ||
                      document.content_type === 'application/pdf') && (
                      <button type="button" className="ghost sm" onClick={() => void openDocument(document.id)}>
                        View
                      </button>
                    )}
                    <button type="button" className="ghost sm" onClick={() => void exportDocument(document.id)}>
                      Download
                    </button>
                    <button type="button" className="dng sm" onClick={() => void removeDocument(document)} disabled={busy}>
                      {isAssociate ? 'Request delete' : 'Delete'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </fieldset>
  );
}
