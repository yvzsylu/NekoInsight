import { assertEquals } from 'jsr:@std/assert@1';
import { corsHeaders } from './cors.ts';

Deno.test('CORS allows only the console origin (normalized)', () => {
  const headers = corsHeaders('http://localhost:3000/some/path');
  assertEquals(headers['Access-Control-Allow-Origin'], 'http://localhost:3000');
  assertEquals(headers.Vary, 'Origin');
});
