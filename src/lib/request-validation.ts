export type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: 'too_large' | 'invalid' | 'unreadable' };

type BoundedBodyResult =
  | { ok: true; bytes: ArrayBuffer }
  | { ok: false; reason: 'too_large' | 'invalid' | 'unreadable' };

async function readBoundedBody(request: Request, maxBytes: number): Promise<BoundedBodyResult> {
  const contentLength = request.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > maxBytes) {
    return { ok: false, reason: 'too_large' };
  }

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, reason: 'invalid' };

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch (error) {
          console.error('Could not cancel an oversized request body:', error);
        }
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch (error) {
    console.error('Could not read the request body:', error);
    return { ok: false, reason: 'unreadable' };
  } finally {
    reader.releaseLock();
  }

  const buffer = new ArrayBuffer(totalBytes);
  const bytes = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes: buffer };
}

export async function readJsonBody(
  request: Request,
  maxBytes: number,
): Promise<JsonBodyResult> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return { ok: false, reason: 'invalid' };
  }

  const body = await readBoundedBody(request, maxBytes);
  if (!body.ok) return body;
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(body.bytes)) as unknown };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export async function readFormData(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; value: FormData } | { ok: false; reason: 'too_large' | 'invalid' | 'unreadable' }> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!/^multipart\/form-data(?:\s*;|$)/i.test(contentType) || !/\bboundary=/i.test(contentType)) {
    return { ok: false, reason: 'invalid' };
  }
  const body = await readBoundedBody(request, maxBytes);
  if (!body.ok) return body;
  try {
    const boundedRequest = new Request(request.url, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: body.bytes,
    });
    return { ok: true, value: await boundedRequest.formData() };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}
