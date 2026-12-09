import { describe, expect, it } from 'vitest';
import { authErrorKey, safeNext } from '@/lib/auth-errors';
import { buildCsp, createNonce } from '@/lib/csp';
import { isPublicRoute } from '@/lib/routes';

describe('content security policy', () => {
  const csp = buildCsp('abc', 'http://127.0.0.1:54321', false);

  it('only runs scripts with the nonce', () => {
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain('unsafe-eval');
    expect(buildCsp('abc', 'http://127.0.0.1:54321', true)).toContain("'unsafe-eval'");
  });

  it('limits network access to the app and the Supabase API (http and websocket)', () => {
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321");
    expect(buildCsp('n', 'https://x.supabase.co', false)).toContain('wss://x.supabase.co');
  });

  it('forbids framing, plugins and foreign form targets', () => {
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "form-action 'self'", "base-uri 'self'"]) {
      expect(csp).toContain(d);
    }
  });

  it('creates fresh random nonces', () => {
    const a = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(createNonce()).not.toBe(a);
  });
});

describe('auth helpers', () => {
  it('maps auth errors to message keys, never raw text', () => {
    expect(authErrorKey({ code: 'invalid_credentials', status: 400 }, 'password')).toBe('invalidCredentials');
    expect(authErrorKey({ code: 'otp_expired', status: 403 }, 'code')).toBe('invalidCode');
    expect(authErrorKey({ code: 'over_email_send_rate_limit', status: 429 }, 'code')).toBe('rateLimited');
    expect(authErrorKey({ status: 500 }, 'password')).toBe('generic');
  });

  it('only redirects to same-site paths after sign-in', () => {
    expect(safeNext('/reports/1?tab=x')).toBe('/reports/1?tab=x');
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'reports', null, undefined]) {
      expect(safeNext(bad)).toBe('/');
    }
  });

  it('knows which routes are public', () => {
    expect(isPublicRoute('/login')).toBe(true);
    expect(isPublicRoute('/loginx')).toBe(false);
    expect(isPublicRoute('/reports')).toBe(false);
  });
});
