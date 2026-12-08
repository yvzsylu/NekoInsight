import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { detectDelimiter, parseCsv } from './csv.ts';

Deno.test('parses quotes, escaped quotes, embedded newlines and CRLF', () => {
  const text = 'id,name,note\r\n1,"Oto, Yedek","say ""hi""\nnext line"\r\n2,Plain,\r\n';
  assertEquals(parseCsv(text), [
    ['id', 'name', 'note'],
    ['1', 'Oto, Yedek', 'say "hi"\nnext line'],
    ['2', 'Plain', ''],
  ]);
});

Deno.test('strips a UTF-8 BOM and ignores blank lines', () => {
  assertEquals(parseCsv('﻿a,b\n\n1,2\n'), [['a', 'b'], ['1', '2']]);
});

Deno.test('detects semicolon files (Turkish Excel) and keeps comma decimals intact', () => {
  const text = 'şehir;tutar\nİzmir;12,5\n';
  assertEquals(detectDelimiter(text), ';');
  assertEquals(parseCsv(text), [['şehir', 'tutar'], ['İzmir', '12,5']]);
  assertEquals(detectDelimiter('a,"b;c";d,e\n'), ',');
});

Deno.test('rejects an unterminated quote', () => {
  assertThrows(() => parseCsv('a,b\n"oops,1\n'), Error, 'unterminated');
});
