import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { saveFeedback } from '@/lib/report/feedback';

/** Records calls of the query builder chain used by saveFeedback. */
function fakeClient(existing: boolean, fail?: 'update' | 'insert') {
  const calls: string[] = [];
  const client = {
    from: () => ({
      update: (values: unknown) => {
        calls.push(`update ${JSON.stringify(values)}`);
        const chain = {
          eq: () => chain,
          select: () => Promise.resolve(fail === 'update' ? { data: null, error: { code: '42501' } } : { data: existing ? [{}] : [], error: null }),
        };
        return chain;
      },
      insert: (values: unknown) => {
        calls.push(`insert ${JSON.stringify(values)}`);
        return Promise.resolve({ error: fail === 'insert' ? { code: '23505' } : null });
      },
    }),
  } as unknown as SupabaseClient;
  return { client, calls };
}

const feedback = { runId: 'r', userId: 'u', rating: 1 as const, comment: null };

describe('saveFeedback', () => {
  it('updates an existing rating without touching the key columns', async () => {
    const { client, calls } = fakeClient(true);
    expect(await saveFeedback(client, feedback)).toBe(true);
    expect(calls).toEqual(['update {"rating":1,"comment":null}']);
  });

  it('inserts the first rating', async () => {
    const { client, calls } = fakeClient(false);
    expect(await saveFeedback(client, feedback)).toBe(true);
    expect(calls[1]).toBe('insert {"run_id":"r","user_id":"u","rating":1,"comment":null}');
  });

  it('reports failures', async () => {
    expect(await saveFeedback(fakeClient(false, 'update').client, feedback)).toBe(false);
    expect(await saveFeedback(fakeClient(false, 'insert').client, feedback)).toBe(false);
  });
});
