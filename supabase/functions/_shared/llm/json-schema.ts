import { z } from '../deps.ts';

/**
 * JSON Schema keywords sent to Gemini in `responseJsonSchema`
 * (https://ai.google.dev/gemini-api/docs/structured-output). Value bounds
 * (minItems, maximum, format, pattern, lengths) are dropped on purpose: the
 * API rejects schemas whose constraints produce "too many states", and zod
 * enforces every bound after parsing anyway (with a correction turn).
 */
const KEPT = new Set([
  '$defs',
  '$ref',
  'type',
  'title',
  'description',
  'enum',
  'items',
  'anyOf',
  'properties',
  'additionalProperties',
  'required',
]);

function clean(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(clean);
  if (node === null || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === 'oneOf') {
      out.anyOf = clean(value);
    } else if (key === 'const') {
      out.enum = [value];
    } else if (key === 'properties' || key === '$defs') {
      out[key] = Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, clean(v)]));
    } else if (KEPT.has(key)) {
      out[key] = clean(value);
    }
  }
  return out;
}

/** Converts a zod schema into the JSON Schema subset used for Gemini structured output. */
export function toResponseSchema(schema: z.ZodType): Record<string, unknown> {
  return clean(z.toJSONSchema(schema, { target: 'draft-2020-12', unrepresentable: 'any', io: 'output' })) as Record<
    string,
    unknown
  >;
}
