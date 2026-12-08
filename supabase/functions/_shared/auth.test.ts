import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { CALLER_SECRET_HEADER, requireUser, safeEqual, verifyCallerSecret } from './auth.ts';
import { AppError } from './errors.ts';

const secret = 'a'.repeat(64);
const request = (value?: string) =>
  new Request('http://local/run-report', { method: 'POST', headers: value ? { [CALLER_SECRET_HEADER]: value } : {} });

Deno.test('safeEqual compares exactly', () => {
  assertEquals(safeEqual('abc', 'abc'), true);
  assertEquals(safeEqual('abc', 'abd'), false);
  assertEquals(safeEqual('abc', 'abcd'), false);
  assertEquals(safeEqual('', ''), true);
});

Deno.test('caller secret: correct value passes', () => {
  verifyCallerSecret(request(secret), { N8N_CALLER_SECRET: secret });
});

Deno.test('caller secret: wrong, missing or unconfigured is rejected', () => {
  assertThrows(() => verifyCallerSecret(request('b'.repeat(64)), { N8N_CALLER_SECRET: secret }), AppError);
  assertThrows(() => verifyCallerSecret(request(), { N8N_CALLER_SECRET: secret }), AppError);
  assertThrows(() => verifyCallerSecret(request(secret), { N8N_CALLER_SECRET: undefined }), AppError);
});

Deno.test('requireUser rejects secret callers', () => {
  assertEquals(requireUser({ mode: 'user', userId: 'u1', email: null }), 'u1');
  assertThrows(() => requireUser({ mode: 'secret' }), AppError, 'signed-in user');
});
