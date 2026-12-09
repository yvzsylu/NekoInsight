/** Maps Supabase Auth errors to message keys under `auth.errors` (never shows raw server text). */
export type AuthErrorKey = 'invalidCredentials' | 'invalidCode' | 'rateLimited' | 'generic';

export function authErrorKey(error: { code?: string; status?: number } | null | undefined, kind: 'password' | 'code'): AuthErrorKey {
  if (!error) return 'generic';
  if (error.status === 429 || error.code?.startsWith('over_')) return 'rateLimited';
  if (error.code === 'invalid_credentials') return 'invalidCredentials';
  if (error.code === 'otp_expired' || error.code === 'otp_disabled') return 'invalidCode';
  if (error.status === 400 || error.status === 401 || error.status === 403) {
    return kind === 'password' ? 'invalidCredentials' : 'invalidCode';
  }
  return 'generic';
}

/** Only same-site paths are allowed as post-login destinations. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
