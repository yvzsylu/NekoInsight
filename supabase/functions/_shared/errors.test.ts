import { assertEquals } from 'jsr:@std/assert@1';
import { z } from './deps.ts';
import { AppError, errorResponse } from './errors.ts';
import { LlmOutputError, LlmUnavailableError } from './llm/types.ts';

Deno.test('AppError keeps its public message and status', async () => {
  const res = errorResponse(new AppError('forbidden', 'Requires analyst role'), 'req-1');
  assertEquals(res.status, 403);
  assertEquals(await res.json(), {
    error: { code: 'forbidden', message: 'Requires analyst role' },
    requestId: 'req-1',
  });
});

Deno.test('zod errors become 400 with paths, not values', async () => {
  const parsed = z.strictObject({ email: z.email() }).safeParse({ email: 'not-an-email-secret' });
  const res = errorResponse(parsed.error, 'req-2');
  assertEquals(res.status, 400);
  const body = await res.json();
  assertEquals(body.error.code, 'bad_request');
  assertEquals(body.error.details.issues[0].path, 'email');
  assertEquals(JSON.stringify(body).includes('not-an-email-secret'), false);
});

Deno.test('AI provider failures become 503 without internals', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const res = errorResponse(new LlmUnavailableError('report.plan: model call failed (HTTP 503)'), 'req-4');
    assertEquals(res.status, 503);
    assertEquals((await res.json()).error.code, 'upstream_unavailable');
    const bad = errorResponse(new LlmOutputError('report.plan', ['blocks: required']), 'req-5');
    assertEquals(bad.status, 503);
    assertEquals(JSON.stringify(await bad.json()).includes('blocks'), false);
  } finally {
    console.error = original;
  }
});

Deno.test('unexpected errors are hidden behind a generic message', async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const res = errorResponse(new Error('connection to postgres://user:pw@host failed'), 'req-3');
    assertEquals(res.status, 500);
    const body = await res.json();
    assertEquals(body, { error: { code: 'internal', message: 'Internal error' }, requestId: 'req-3' });
  } finally {
    console.error = original;
  }
});
