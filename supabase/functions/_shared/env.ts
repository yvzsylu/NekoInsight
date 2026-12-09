import { z } from './deps.ts';

const EnvSchema = z
  .object({
    SUPABASE_URL: z.url(),
    SUPABASE_DB_URL: z.string().startsWith('postgres'),
    LLM_PROVIDER: z.enum(['gemini', 'mock']).default('gemini'),
    GEMINI_API_KEY: z.string().min(10).optional(),
    GEMINI_MODEL_SMART: z.string().min(1).optional(),
    GEMINI_MODEL_FAST: z.string().min(1).optional(),
    N8N_CALLER_SECRET: z.string().min(32).optional(),
    CONSOLE_ORIGIN: z.url().default('http://localhost:3000'),
    AI_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(10),
    // Smart-model questions per day, shared by all projects (the free tier allows about 20); then the fast model.
    AI_SMART_DAILY_BUDGET: z.coerce.number().int().nonnegative().default(20),
    // Per model call. The smart model usually plans in 2–15 s; past this the call moves to the fast model.
    LLM_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(140_000).default(30_000),
    // Total time for one AI job; must stay under the Edge Runtime wall clock (150 s on the Free plan).
    JOB_DEADLINE_MS: z.coerce.number().int().min(10_000).max(140_000).default(120_000),
    QUERY_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(8_000),
    QUERY_ROW_CAP: z.coerce.number().int().min(10).max(10_000).default(1_000),
  })
  .superRefine((env, ctx) => {
    if (env.LLM_PROVIDER !== 'gemini') return;
    for (const key of ['GEMINI_API_KEY', 'GEMINI_MODEL_SMART', 'GEMINI_MODEL_FAST'] as const) {
      if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'required when LLM_PROVIDER=gemini' });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Parses an environment source; throws listing variable names only (never values). */
export function loadEnv(source: Record<string, string | undefined>): Env {
  // An empty line such as `GEMINI_API_KEY=` in an env file means "not set".
  const present = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined && value !== ''));
  const result = EnvSchema.safeParse(present);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid Edge Function environment: ${problems.join('; ')}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Environment of the running function, validated once (fails fast on first use). */
export function getEnv(): Env {
  cached ??= loadEnv(Deno.env.toObject());
  return cached;
}
