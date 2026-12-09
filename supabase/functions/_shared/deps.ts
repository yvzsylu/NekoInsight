// Single place for third-party dependencies of the Edge Functions, pinned with
// npm: specifiers so `functions serve`, `functions deploy` and `deno test`
// resolve the same versions without an import map.
export { z } from 'npm:zod@4.6.7';
export { createClient } from 'npm:@supabase/supabase-js@2.120.0';
export type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
export { withSupabase } from 'npm:@supabase/server@1.10.0';
export type { SupabaseContext } from 'npm:@supabase/server@1.10.0';
export { ApiError, GoogleGenAI, ThinkingLevel } from 'npm:@google/genai@3.7.0';
export { parse as parsePostgres } from 'npm:libpg-query@18.3.0';
export { default as postgres } from 'npm:postgres@4.2.0';
export type { Sql, TransactionSql } from 'npm:postgres@4.2.0';
