import { cloudflareEnv } from './server-db';

export async function caseDocumentsBucket(): Promise<R2Bucket> {
  const { CASE_DOCUMENTS } = await cloudflareEnv();
  if (!CASE_DOCUMENTS) throw new Error('Private R2 document storage is not configured.');
  return CASE_DOCUMENTS;
}

export async function removeStoredCaseFiles(paths: string[]) {
  if (paths.length === 0) return;
  const bucket = await caseDocumentsBucket();
  try {
    await bucket.delete(paths);
  } catch (error) {
    console.error('Could not remove case files from private storage:', error);
    throw new Error('Could not delete the case documents from secure storage.');
  }
}
