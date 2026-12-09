import { NextResponse } from 'next/server';
import { authenticateActor, authorizeCaseAccess } from '@/lib/server-authorization';
import { caseDocumentsBucket } from '@/lib/case-files';
import { serviceDb } from '@/lib/server-db';
import * as ops from '@/lib/chamber-ops';
import { readJsonBody } from '@/lib/request-validation';

export const dynamic = 'force-dynamic';

const ID_PATTERN = /^[a-z0-9_-]{1,64}$/i;

type DeletionRequestRow = {
  id: string;
  target_type: 'case' | 'document';
  case_id: string | null;
  document_id: string | null;
  target_label: string;
  requester_name: string;
  reason: string | null;
  requested_at: string;
};

export async function GET(req: Request) {
  try {
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    if (auth.actor.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only the Super Admin can review deletion requests.' }, { status: 403 });
    }

    const db = await serviceDb();
    if (new URL(req.url).searchParams.get('countOnly') === '1') {
      const count = await db.prepare('SELECT COUNT(*) AS count FROM deletion_requests WHERE status = ?')
        .bind('pending')
        .first<{ count: number }>();
      return NextResponse.json({ count: count?.count ?? 0 }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const result = await db.prepare(`
      SELECT id, target_type, case_id, document_id, target_label, requester_name, reason, requested_at
      FROM deletion_requests WHERE status = ? ORDER BY requested_at DESC LIMIT 100
    `).bind('pending').all<DeletionRequestRow>();
    if (!result.success) {
      console.error('Could not load deletion requests:', result.error);
      return NextResponse.json({ error: 'Could not load deletion requests.' }, { status: 500 });
    }
    return NextResponse.json({ data: result.results }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Deletion request query failed:', error);
    return NextResponse.json({ error: 'Could not load deletion requests.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    if (auth.actor.role !== 'associate') {
      return NextResponse.json({ error: 'The Super Admin can delete items directly.' }, { status: 403 });
    }

    const parsedBody = await readJsonBody(req, 16 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        {
          error: parsedBody.reason === 'too_large'
            ? 'Request is too large.'
            : parsedBody.reason === 'unreadable'
              ? 'Could not read the request. Please try again.'
              : 'Invalid deletion request.',
        },
        { status: parsedBody.reason === 'too_large' ? 413 : parsedBody.reason === 'unreadable' ? 500 : 400 },
      );
    }
    const body = parsedBody.value;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid deletion request.' }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;
    const targetType = payload.targetType;
    const caseId = typeof payload.caseId === 'string' ? payload.caseId : '';
    const documentId = typeof payload.documentId === 'string' ? payload.documentId : '';
    if (
      (targetType !== 'case' && targetType !== 'document') ||
      !ID_PATTERN.test(caseId) ||
      (targetType === 'document' && !ID_PATTERN.test(documentId)) ||
      (targetType === 'case' && documentId)
    ) {
      return NextResponse.json({ error: 'Invalid deletion request.' }, { status: 400 });
    }

    const access = await authorizeCaseAccess(auth.actor, caseId);
    if (!access.authorized) return access.response;

    const db = await serviceDb();
    let targetLabel = access.caseData.title;
    if (targetType === 'document') {
      const document = await db.prepare(`
        SELECT file_name FROM case_documents WHERE id = ? AND case_id = ?
      `).bind(documentId, caseId).first<{ file_name: string }>();
      if (!document) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
      targetLabel = `${access.caseData.title} — ${document.file_name}`;
    }

    const pending = targetType === 'case'
      ? await db.prepare(`
        SELECT id FROM deletion_requests
        WHERE target_type = ? AND status = ? AND case_id = ? AND document_id IS NULL
      `).bind(targetType, 'pending', caseId).first<{ id: string }>()
      : await db.prepare(`
        SELECT id FROM deletion_requests
        WHERE target_type = ? AND status = ? AND document_id = ?
      `).bind(targetType, 'pending', documentId).first<{ id: string }>();
    if (pending) {
      return NextResponse.json({ error: 'A deletion request is already pending for this item.' }, { status: 409 });
    }

    const id = crypto.randomUUID();
    const inserted = await db.prepare(`
      INSERT OR IGNORE INTO deletion_requests (
        id, target_type, case_id, document_id, target_label, requester_id, requester_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      targetType,
      caseId,
      targetType === 'document' ? documentId : null,
      targetLabel.slice(0, 255),
      auth.actor.id,
      auth.actor.name,
    ).run();

    if (!inserted.success) {
      console.error('Could not save deletion request:', inserted);
      return NextResponse.json({ error: 'Could not request deletion.' }, { status: 500 });
    }
    if (inserted.meta.changes === 0) {
      return NextResponse.json({ error: 'A deletion request is already pending for this item.' }, { status: 409 });
    }

    try {
      await ops.addCaseActivity(
        caseId,
        auth.actor,
        'deletion_requested',
        `Requested deletion of ${targetType}: ${targetLabel}`,
      );
    } catch (activityError) {
      console.error('Deletion request saved but its history entry could not be recorded:', activityError);
      return NextResponse.json(
        { error: 'The deletion request was sent, but its history entry could not be recorded.' },
        { status: 500 },
      );
    }
    await ops.recordSecurityEvent({
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: 'deletion.request',
      targetType,
      targetId: targetType === 'case' ? caseId : documentId,
      outcome: 'success',
    });

    return NextResponse.json({ data: { id } }, { status: 201 });
  } catch (error) {
    if (error instanceof ops.SecurityAuditLogError) {
      return NextResponse.json(
        { error: 'The deletion change was applied, but its security audit record could not be saved.' },
        { status: 500 },
      );
    }
    console.error('Deletion request creation failed:', error);
    return NextResponse.json({ error: 'Could not request deletion.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    if (auth.actor.role !== 'superadmin') {
      return NextResponse.json({ error: 'Only the Super Admin can review deletion requests.' }, { status: 403 });
    }

    const parsedBody = await readJsonBody(req, 16 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        {
          error: parsedBody.reason === 'too_large'
            ? 'Request is too large.'
            : parsedBody.reason === 'unreadable'
              ? 'Could not read the request. Please try again.'
              : 'Invalid deletion decision.',
        },
        { status: parsedBody.reason === 'too_large' ? 413 : parsedBody.reason === 'unreadable' ? 500 : 400 },
      );
    }
    const body = parsedBody.value;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid deletion decision.' }, { status: 400 });
    }

    const payload = body as Record<string, unknown>;
    const requestId = typeof payload.requestId === 'string' ? payload.requestId : '';
    const decision = payload.decision;
    if (!ID_PATTERN.test(requestId) || (decision !== 'approve' && decision !== 'reject')) {
      return NextResponse.json({ error: 'Invalid deletion decision.' }, { status: 400 });
    }

    const db = await serviceDb();
    const request = await db.prepare(`
      SELECT id, target_type, case_id, document_id, target_label
      FROM deletion_requests WHERE id = ? AND status = ?
    `).bind(requestId, 'pending').first<Pick<DeletionRequestRow, 'id' | 'target_type' | 'case_id' | 'document_id' | 'target_label'>>();
    if (!request) return NextResponse.json({ error: 'This request is no longer pending.' }, { status: 409 });

    let activityCaseId = request.case_id;
    let activitySummary = `${decision === 'approve' ? 'Approved' : 'Rejected'} deletion request: ${request.target_label}`;

    if (decision === 'approve') {
      if (request.target_type === 'case') {
        if (!request.case_id || !(await ops.getCaseById(request.case_id))) {
          return NextResponse.json({ error: 'This case no longer exists. Reject the stale request instead.' }, { status: 409 });
        }
        await ops.deleteCase(request.case_id);
      } else {
        if (!request.document_id || !request.case_id) {
          return NextResponse.json({ error: 'This document no longer exists. Reject the stale request instead.' }, { status: 409 });
        }
        const document = await db.prepare(`
          SELECT id, case_id, storage_path FROM case_documents WHERE id = ? AND case_id = ?
        `).bind(request.document_id, request.case_id).first<{ id: string; case_id: string; storage_path: string }>();
        if (!document) {
          return NextResponse.json({ error: 'This document no longer exists. Reject the stale request instead.' }, { status: 409 });
        }
        activityCaseId = document.case_id;
        await (await caseDocumentsBucket()).delete(document.storage_path);
        const deletion = await db.prepare('DELETE FROM case_documents WHERE id = ?').bind(document.id).run();
        if (!deletion.success) {
          console.error('Could not remove approved document metadata:', deletion.error);
          return NextResponse.json({ error: 'The file was removed, but its case record could not be updated.' }, { status: 500 });
        }
        activitySummary = `Approved deletion: ${request.target_label}`;
      }
    }

    const updated = await db.prepare(`
      UPDATE deletion_requests
      SET status = ?, reviewed_by = ?, reviewed_at = ?
      WHERE id = ? AND status = ?
    `).bind(
      decision === 'approve' ? 'approved' : 'rejected',
      auth.actor.id,
      new Date().toISOString(),
      requestId,
      'pending',
    ).run();
    if (!updated.success) {
      console.error('Could not record deletion decision:', updated.error);
      return NextResponse.json({ error: 'The item was handled, but the decision could not be recorded.' }, { status: 500 });
    }
    if (updated.meta.changes !== 1) {
      return NextResponse.json({ error: 'This request was already reviewed.' }, { status: 409 });
    }

    if (activityCaseId && !(decision === 'approve' && request.target_type === 'case')) {
      try {
        await ops.addCaseActivity(
          activityCaseId,
          auth.actor,
          decision === 'approve' ? 'deletion_approved' : 'deletion_rejected',
          activitySummary,
        );
      } catch (activityError) {
        console.error('Deletion decision recorded but its history entry could not be recorded:', activityError);
        return NextResponse.json(
          { error: 'The deletion decision was recorded, but its history entry could not be recorded.' },
          { status: 500 },
        );
      }
    }

    await ops.recordSecurityEvent({
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: `deletion.${decision}`,
      targetType: request.target_type,
      targetId: request.target_type === 'case' ? request.case_id : request.document_id,
      outcome: 'success',
    });
    return NextResponse.json({ data: true });
  } catch (error) {
    if (error instanceof ops.SecurityAuditLogError) {
      return NextResponse.json(
        { error: 'The deletion decision was applied, but its security audit record could not be saved.' },
        { status: 500 },
      );
    }
    console.error('Deletion request review failed:', error);
    return NextResponse.json({ error: 'Could not review this request.' }, { status: 500 });
  }
}
