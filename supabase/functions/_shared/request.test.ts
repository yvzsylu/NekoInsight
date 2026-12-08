import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { AppError } from './errors.ts';
import { readJson } from './request.ts';
import { z } from './deps.ts';

const Body = z.strictObject({ name: z.string() });
const post = (body: string) => new Request('http://local/x', { method: 'POST', body });

Deno.test('valid JSON body is parsed', async () => {
  assertEquals(await readJson(post('{"name":"a"}'), Body), { name: 'a' });
});

Deno.test('unknown keys are rejected (strict)', async () => {
  await assertRejects(() => readJson(post('{"name":"a","admin":true}'), Body), z.ZodError);
});

Deno.test('non-JSON, non-POST and oversized bodies are rejected', async () => {
  await assertRejects(() => readJson(post('not json'), Body), AppError, 'JSON');
  await assertRejects(() => readJson(new Request('http://local/x'), Body), AppError, 'POST');
  await assertRejects(() => readJson(post(JSON.stringify({ name: 'x'.repeat(70_000) })), Body), AppError, 'too large');
});
