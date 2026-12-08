import type { z } from '../deps.ts';

export type ParseOutcome<T> = { ok: true; data: T } | { ok: false; issues: string[] };

/** Parses model text as JSON and validates it; never throws. */
export function parseModelJson<T extends z.ZodType>(schema: T, text: string | undefined): ParseOutcome<z.infer<T>> {
  if (!text) return { ok: false, issues: ['empty response'] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, issues: ['response is not valid JSON'] };
  }
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    issues: result.error.issues.slice(0, 10).map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
  };
}

/** Follow-up turn asking the model to fix its previous output. */
export function correctionMessage(issues: string[]): string {
  return `Your previous JSON did not match the required schema:\n- ${
    issues.join('\n- ')
  }\nReturn the corrected JSON only.`;
}
