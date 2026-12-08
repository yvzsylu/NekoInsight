/**
 * CORS for browser callers: only the console origin. Native mobile apps do not
 * use CORS. `withSupabase` answers preflight requests and stamps these headers
 * on every response.
 */
export function corsHeaders(consoleOrigin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': new URL(consoleOrigin).origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}
