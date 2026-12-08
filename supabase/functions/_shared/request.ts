import { AppError } from './errors.ts';
import type { z } from './deps.ts';

const MAX_BODY_BYTES = 64 * 1024;

/** Reads and validates a JSON body against a strict schema. */
export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  if (req.method !== 'POST') throw new AppError('bad_request', 'Use POST');
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_BYTES) throw new AppError('payload_too_large', 'Request body too large');
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new AppError('payload_too_large', 'Request body too large');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AppError('bad_request', 'Body must be JSON');
  }
  return schema.parse(raw);
}
