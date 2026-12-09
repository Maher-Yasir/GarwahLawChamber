import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { caseDocumentsBucket } from '@/lib/case-files';
import { authenticateActor, authorizeCaseAccess } from '@/lib/server-authorization';
import { serviceDb } from '@/lib/server-db';
import * as ops from '@/lib/chamber-ops';
import { readFormData } from '@/lib/request-validation';
import { hasAllowedFileSignature } from '@/lib/upload-validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_BATCH_SIZE = MAX_FILE_SIZE;
const MAX_FORM_SIZE = MAX_BATCH_SIZE + 256 * 1024;
const MAX_FILES_PER_UPLOAD = 10;
const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  heic: 'image/heic',
  heif: 'image/heif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  '3gp': 'video/3gpp',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
};

type RouteContext = { params: Promise<{ caseId: string }> };
type CaseDocument = {
  id: string;
  file_name: string;
  content_type: string;
  file_size: number;
  uploaded_by: string | null;
  created_at: string;
};

export async function GET(_req: Request, { params }: RouteContext) {
  try {
    const { caseId } = await params;
    const auth = await authenticateActor(_req);
    if (!auth.authorized) return auth.response;

    const access = await authorizeCaseAccess(auth.actor, caseId);
    if (!access.authorized) return access.response;

    const db = await serviceDb();
    const result = await db.prepare(`
      SELECT id, file_name, content_type, file_size, uploaded_by, created_at
      FROM case_documents WHERE case_id = ? ORDER BY created_at DESC
    `).bind(caseId).all<CaseDocument>();

    if (!result.success) {
      console.error('Could not load case documents:', result.error);
      return NextResponse.json({ error: 'Could not load case documents.' }, { status: 500 });
    }

    return NextResponse.json({ data: result.results }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Case document request failed:', error);
    return NextResponse.json({ error: 'Could not load case documents.' }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: RouteContext) {
  try {
    const { caseId } = await params;
    const auth = await authenticateActor(req, 'upload');
    if (!auth.authorized) return auth.response;

    const access = await authorizeCaseAccess(auth.actor, caseId);
    if (!access.authorized) return access.response;

    const parsedForm = await readFormData(req, MAX_FORM_SIZE);
    if (!parsedForm.ok) {
      return NextResponse.json(
        {
          error: parsedForm.reason === 'too_large'
            ? 'The upload request is too large.'
            : parsedForm.reason === 'unreadable'
              ? 'Could not read the upload. Please try again.'
              : 'Choose a document to upload.',
        },
        { status: parsedForm.reason === 'too_large' ? 413 : parsedForm.reason === 'unreadable' ? 500 : 400 },
      );
    }
    const form = parsedForm.value;

    const entries = form.getAll('files');
    const fileEntries = entries.length ? entries : form.getAll('file');
    const files = fileEntries.filter((entry): entry is File => typeof entry !== 'string');
    if (!files.length || files.length !== fileEntries.length) {
      return NextResponse.json({ error: 'Choose one or more files to upload.' }, { status: 400 });
    }
    if (files.length > MAX_FILES_PER_UPLOAD) {
      return NextResponse.json({ error: `Upload no more than ${MAX_FILES_PER_UPLOAD} files at a time.` }, { status: 413 });
    }

    let batchSize = 0;
    const validatedFiles: {
      fileName: string;
      extension: string;
      contentType: string;
      bytes: Uint8Array;
      fileSize: number;
    }[] = [];
    for (const file of files) {
      if (file.size < 1 || file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: 'Each file must be between 1 byte and 20 MiB.' }, { status: 413 });
      }
      batchSize += file.size;
      if (batchSize > MAX_BATCH_SIZE) {
        return NextResponse.json({ error: 'The total size for one upload must be 20 MiB or smaller.' }, { status: 413 });
      }

      const fileName = file.name.replace(/[\\/\u0000-\u001f\u007f]/g, '_').trim();
      const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
      const contentType = FILE_TYPES[extension];
      if (!fileName || fileName.length > 255 || !contentType || file.type !== contentType) {
        return NextResponse.json(
          { error: 'Use supported image, video, PDF, Word, or Excel files.' },
          { status: 415 },
        );
      }
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch (readError) {
        console.error('Could not read selected case file:', readError);
        return NextResponse.json({ error: 'Could not read all selected files. No documents were added.' }, { status: 500 });
      }
      if (!hasAllowedFileSignature(extension, bytes)) {
        return NextResponse.json(
          { error: 'The file contents do not match the selected file type.' },
          { status: 415 },
        );
      }
      validatedFiles.push({ fileName, extension, contentType, bytes, fileSize: file.size });
    }

    const db = await serviceDb();
    const bucket = await caseDocumentsBucket();
    const uploadedPaths: string[] = [];
    const cleanupUploadedPaths = async () => {
      if (!uploadedPaths.length) return;
      try {
        await bucket.delete(uploadedPaths);
      } catch (cleanupError) {
        console.error('Could not clean up incomplete case upload:', cleanupError);
      }
    };
    const rows: {
      id: string;
      case_id: string;
      file_name: string;
      content_type: string;
      file_size: number;
      storage_path: string;
      uploaded_by: string;
      created_at: string;
    }[] = [];

    for (const item of validatedFiles) {
      const storagePath = `${caseId}/${randomUUID()}.${item.extension}`;

      try {
        uploadedPaths.push(storagePath);
        await bucket.put(storagePath, item.bytes, {
          httpMetadata: { contentType: item.contentType },
        });
      } catch (uploadError) {
        console.error('Case document storage upload failed:', uploadError);
        await cleanupUploadedPaths();
        return NextResponse.json(
          { error: 'Could not upload all selected files. Check the private storage bucket setup.' },
          { status: 500 },
        );
      }
      rows.push({
        id: randomUUID(),
        case_id: caseId,
        file_name: item.fileName,
        content_type: item.contentType,
        file_size: item.fileSize,
        storage_path: storagePath,
        uploaded_by: auth.actor.id,
        created_at: new Date().toISOString(),
      });
    }

    const insertResults: { success: boolean; error?: string }[] = await db.batch(rows.map((row) =>
      db.prepare(`
        INSERT INTO case_documents (id, case_id, file_name, content_type, file_size, storage_path, uploaded_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        row.id,
        row.case_id,
        row.file_name,
        row.content_type,
        row.file_size,
        row.storage_path,
        row.uploaded_by,
        row.created_at,
      ),
    ));

    let insertError: { success: boolean; error?: string } | undefined;
    for (const result of insertResults) {
      if (!result.success) {
        insertError = result;
        break;
      }
    }
    if (insertError) {
      console.error('Could not save case document metadata:', insertError.error);
      await cleanupUploadedPaths();
      return NextResponse.json({ error: 'The documents could not be added to the case.' }, { status: 500 });
    }

    let historyWarning: string | undefined;
    try {
      const summary = rows.length === 1
        ? `Added document: ${rows[0].file_name}`
        : `Added ${rows.length} documents`;
      await ops.addCaseActivity(caseId, auth.actor, 'document_added', summary);
    } catch (activityError) {
      console.error('Documents uploaded but their history entry could not be recorded:', activityError);
      historyWarning = 'Documents were uploaded, but their history entry could not be recorded.';
    }
    await ops.recordSecurityEvent({
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: 'document.upload',
      targetType: 'case',
      targetId: caseId,
      outcome: 'success',
    });

    const data = rows.map(({ id, file_name, content_type, file_size, uploaded_by, created_at }) => ({
      id,
      file_name,
      content_type,
      file_size,
      uploaded_by,
      created_at,
    }));
    return NextResponse.json({ data, warning: historyWarning }, { status: 201 });
  } catch (error) {
    if (error instanceof ops.SecurityAuditLogError) {
      return NextResponse.json(
        { error: 'The documents were uploaded, but their security audit record could not be saved.' },
        { status: 500 },
      );
    }
    console.error('Case document upload failed:', error);
    return NextResponse.json({ error: 'Could not upload the document.' }, { status: 500 });
  }
}
