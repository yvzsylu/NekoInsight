import { corsHeaders } from './cors.ts';
import { type SupabaseClient, withSupabase } from './deps.ts';
import { type Env, getEnv } from './env.ts';
import { AppError, errorResponse } from './errors.ts';

export type CallerMode = 'user' | 'secret';

/** A signed-in user (JWT) or a trusted server caller (secret key + caller secret, e.g. n8n). */
export type Caller =
  | {
    mode: 'user';
    userId: string;
    email: string | null; /** Authenticator assurance level of the session. */
    aal?: 'aal1' | 'aal2';
  }
  | { mode: 'secret' };

export interface HandlerContext {
  req: Request;
  requestId: string;
  env: Env;
  caller: Caller;
  /** RLS-scoped client for the caller (anonymous in secret mode). */
  supabase: SupabaseClient;
  /** Secret-key client; bypasses RLS. Only use after an explicit permission check. */
  admin: SupabaseClient;
}

export const CALLER_SECRET_HEADER = 'x-nekoinsight-caller';

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Secret-key callers must also present N8N_CALLER_SECRET in a header, so a
 * leaked Supabase secret key alone cannot drive report runs.
 */
export function verifyCallerSecret(req: Request, env: Pick<Env, 'N8N_CALLER_SECRET'>): void {
  const expected = env.N8N_CALLER_SECRET;
  const presented = req.headers.get(CALLER_SECRET_HEADER);
  if (!expected || !presented || !safeEqual(presented, expected)) {
    throw new AppError('unauthorized', 'Invalid caller secret');
  }
}

/**
 * Wraps an Edge Function handler: authenticates the caller with
 * @supabase/server (JWT or secret key), applies console-only CORS, and turns
 * every thrown error into a safe JSON response.
 */
export function handle(
  modes: [CallerMode, ...CallerMode[]],
  handler: (ctx: HandlerContext) => Promise<Response>,
): (req: Request) => Promise<Response> {
  const env = getEnv();
  return withSupabase(
    { auth: modes, cors: { headers: corsHeaders(env.CONSOLE_ORIGIN) }, errors: { detailed: false } },
    async (req, ctx) => {
      const requestId = crypto.randomUUID();
      try {
        let caller: Caller;
        if (ctx.authMode === 'user') {
          const userId = ctx.userClaims?.id;
          if (!userId) throw new AppError('unauthorized', 'Missing user');
          caller = {
            mode: 'user',
            userId,
            email: ctx.userClaims?.email ?? null,
            aal: ctx.jwtClaims?.aal === 'aal2' ? 'aal2' : 'aal1',
          };
        } else if (ctx.authMode === 'secret') {
          verifyCallerSecret(req, env);
          caller = { mode: 'secret' };
        } else {
          throw new AppError('unauthorized', 'Unsupported credentials');
        }
        return await handler({ req, requestId, env, caller, supabase: ctx.supabase, admin: ctx.supabaseAdmin });
      } catch (error) {
        return errorResponse(error, requestId);
      }
    },
  );
}

/** The user id of a user caller; secret callers must name the acting user explicitly. */
export function requireUser(caller: Caller): string {
  if (caller.mode !== 'user') throw new AppError('forbidden', 'This action needs a signed-in user');
  return caller.userId;
}
