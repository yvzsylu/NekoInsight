'use client';

import { publicEnv } from '@/lib/env';
import { createClient } from '@/lib/supabase/client';
import { AgentError } from './api';
import { fileNameFrom } from './filename';

/** Downloads one block of a run as CSV through export-report (audited server-side). */
export async function downloadCsv(runId: string, blockId: string): Promise<void> {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AgentError('unauthorized');
  let res: Response;
  try {
    res = await fetch(`${publicEnv.supabaseUrl}/functions/v1/export-report`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, apikey: publicEnv.supabaseKey, 'content-type': 'application/json' },
      body: JSON.stringify({ runId, blockId }),
    });
  } catch {
    throw new AgentError('network');
  }
  if (!res.ok) {
    const payload = await res.json().catch(() => null) as { error?: { code?: string } } | null;
    throw new AgentError((payload?.error?.code as AgentError['code']) ?? 'internal');
  }
  const blob = await res.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileNameFrom(res.headers.get('content-disposition'), `${blockId}.csv`);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Reruns the current version via run-report (returns when the run is finished). */
export async function rerunReport(reportId: string): Promise<{ runId: string; status: string }> {
  const { data, error } = await createClient().functions.invoke<{ runId: string; status: string }>('run-report', {
    body: { reportId },
  });
  if (error || !data) {
    const context = (error as { context?: Response } | null)?.context;
    const payload = context ? await context.json().catch(() => null) as { error?: { code?: string } } | null : null;
    throw new AgentError((payload?.error?.code as AgentError['code']) ?? (context ? 'internal' : 'network'));
  }
  return data;
}
