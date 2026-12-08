import type { SupabaseClient } from '../deps.ts';

export interface RpcCall {
  fn: string;
  args: Record<string, unknown>;
}

/** Minimal stand-in for a Supabase client that only answers `rpc` calls. */
export function fakeRpcClient(
  answer: (fn: string, args: Record<string, unknown>) => { data: unknown; error: { message: string } | null },
): { client: SupabaseClient; calls: RpcCall[] } {
  const calls: RpcCall[] = [];
  const client = {
    rpc: (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return Promise.resolve(answer(fn, args));
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}
