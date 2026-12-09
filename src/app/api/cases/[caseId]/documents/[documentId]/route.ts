import { NextResponse } from 'next/server';
import { authenticateActor, authorizeCaseAccess } from '@/lib/server-authorization';
import { caseDocumentsBucket } from '@/lib/case-files';
import { serviceDb } from '@/lib/server-db';
import * as ops from '@/lib/chamber-ops';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ caseId: string; documentId: string }> };
type DocumentRow = { storage_path: string; file_name: string; content_type: string };

function contentDisposition(fileName: string, download: boolean) {
  const encodedName = encodeURIComponent(fileName).replace(/['()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodedName}`;
}

export async function GET(req: Request, { params }: RouteContext) {
  try {
    const { caseId, documentId } = await params;
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;

    const access = await authorizeCaseAccess(auth.actor, caseId);
    if (!access.authorized) return access.response;

    const db = await serviceDb();
    const result = await db.prepare(`
      SELECT storage_path, file_name, content_type
      FROM case_documents WHERE id = ? AND case_id = ?
    `).bind(documentId, caseId).first<DocumentRow>();

    if (!result) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

    const bucket = await caseDocumentsBucket();
    const object = await bucket.get(result.storage_path, { range: req.headers });
    if (!object) return NextResponse.json({ error: 'Document file not found.' }, { status: 404 });

    const canPreview = result.content_type.startsWith('image/') ||
      result.content_type.startsWith('video/') ||
      result.content_type === 'application/pdf';
    const download = !canPreview || new URL(req.url).searchParams.get('download') === '1';
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('Content-Type', result.content_type);
    headers.set('Content-Disposition', contentDisposition(result.file_name, download));
    headers.set('Cache-Control', 'private, no-store');
    headers.set('ETag', object.httpEtag);
    if (object.size !== undefined) headers.set('Content-Length', String(object.size));

    return new Response(object.body, { headers });
  } catch (error) {
    console.error('Case document download failed:', error);
    return NextResponse.json({ error: 'Could not open this document.' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: RouteContext) {
  try {
    const { caseId, documentId } = await params;
    const auth = await authenticateActor(req);
    if (!auth.authorized) return auth.response;
    if (auth.actor.role !== 'superadmin') {
      return NextResponse.json({ error: 'Request Super Admin approval to delete this document.' }, { status: 403 });
    }

    const access = await authorizeCaseAccess(auth.actor, caseId);
    if (!access.authorized) return access.response;

    const db = await serviceDb();
    const document = await db.prepare(`
      SELECT storage_path, file_name
      FROM case_documents WHERE id = ? AND case_id = ?
    `).bind(documentId, caseId).first<{ storage_path: string; file_name: string }>();

    if (!document) return NextResponse.json({ error: 'Document not found.' }, { status: 404 });

    const bucket = await caseDocumentsBucket();
    await bucket.delete(document.storage_path);
    const deletion = await db.prepare('DELETE FROM case_documents WHERE id = ? AND case_id = ?')
      .bind(documentId, caseId)
      .run();

    if (!deletion.success) {
      console.error('Could not remove case document metadata:', deletion.error);
      return NextResponse.json({ error: 'The file was removed, but its case record could not be updated.' }, { status: 500 });
    }

    try {
      await ops.addCaseActivity(caseId, auth.actor, 'document_deleted', `Deleted document: ${document.file_name}`);
    } catch (activityError) {
      console.error('Document deleted but its history entry could not be recorded:', activityError);
      return NextResponse.json(
        { error: 'The document was deleted, but its history entry could not be recorded.' },
        { status: 500 },
      );
    }

    await ops.recordSecurityEvent({
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: 'document.delete',
      targetType: 'document',
      targetId: documentId,
      outcome: 'success',
    });
    return NextResponse.json({ data: true });
  } catch (error) {
    if (error instanceof ops.SecurityAuditLogError) {
      return NextResponse.json(
        { error: 'The document was deleted, but its security audit record could not be saved.' },
        { status: 500 },
      );
    }
    console.error('Case document deletion failed:', error);
    return NextResponse.json({ error: 'Could not delete this document.' }, { status: 500 });
  }
}
