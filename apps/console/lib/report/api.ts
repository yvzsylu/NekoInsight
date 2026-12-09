'use client';

import { FunctionsHttpError } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

export type AgentRequest =
  | { action: 'create'; projectId: string; question: string }
  | { action: 'refine'; reportId: string; instruction: string }
  | { action: 'refine_block'; reportId: string; blockId: string; instruction: string }
  | { action: 'revert'; reportId: string; version: number }
  | { action: 'answer_clarification'; reportId: string; answer: string };

export interface AgentResponse {
  reportId: string;
  version: number;
  runId: string;
}

/** Error codes from supabase/functions/_shared/errors.ts, mapped to `errors.*` messages. */
export type AgentErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'upstream_unavailable'
  | 'internal'
  | 'network';

export class AgentError extends Error {
  constructor(readonly code: AgentErrorCode) {
    super(code);
  }
}

const KNOWN = new Set<AgentErrorCode>([
  'bad_request', 'unauthorized', 'forbidden', 'not_found', 'conflict', 'rate_limited', 'upstream_unavailable', 'internal',
]);

/** Calls the report-agent Edge Function with the user's session (it returns 202 and runs in the background). */
export async function callReportAgent(body: AgentRequest): Promise<AgentResponse> {
  const { data, error } = await createClient().functions.invoke<AgentResponse>('report-agent', { body });
  if (!error && data) return data;
  if (error instanceof FunctionsHttpError) {
    const payload = await (error.context as Response).json().catch(() => null) as { error?: { code?: string } } | null;
    const code = payload?.error?.code as AgentErrorCode | undefined;
    throw new AgentError(code && KNOWN.has(code) ? code : 'internal');
  }
  throw new AgentError('network');
}
