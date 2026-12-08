import { assertEquals } from 'jsr:@std/assert@1';
import { columnNames, inferColumns, inferType, toIdentifier, toRecords } from './infer.ts';

Deno.test('column names become unique snake_case identifiers', () => {
  assertEquals(columnNames(['Şehir Adı', 'Order', '2026 Satış', '', 'şehir adı', 'pg_class']), [
    'sehir_adi',
    'order_',
    'c_2026_satis',
    'column_4',
    'sehir_adi_2',
    'c_pg_class',
  ]);
  assertEquals(toIdentifier('  Müşteri No.  ', 'x'), 'musteri_no');
});

Deno.test('types are inferred from every non-empty value', () => {
  assertEquals(inferType(['1', '-2', ''], ','), 'integer');
  assertEquals(inferType(['1', '3000000000'], ','), 'bigint');
  assertEquals(inferType(['1.5', '2'], ','), 'numeric');
  assertEquals(inferType(['1,5', '2'], ';'), 'numeric');
  assertEquals(inferType(['1,5', '2'], ','), 'text');
  assertEquals(inferType(['007', '12'], ','), 'text'); // codes keep leading zeros
  assertEquals(inferType(['2026-02-28', '2026-03-01'], ','), 'date');
  assertEquals(inferType(['2026-02-30'], ','), 'text'); // impossible date
  assertEquals(inferType(['2026-02-28T10:00:00Z', '2026-02-28 11:30'], ','), 'timestamptz');
  assertEquals(inferType(['true', 'F'], ','), 'boolean');
  assertEquals(inferType(['', ''], ','), 'text');
  assertEquals(inferType(['D001', 'D002'], ','), 'text');
});

Deno.test('records use nulls for empties and dot decimals', () => {
  const header = ['bayi', 'tutar', 'tarih'];
  const rows = [['D001', '12,5', '2026-01-02'], ['D002', '', '']];
  const columns = inferColumns(header, rows, ';');
  assertEquals(columns.map((c) => [c.name, c.type, c.nullCount]), [
    ['bayi', 'text', 0],
    ['tutar', 'numeric', 1],
    ['tarih', 'date', 1],
  ]);
  assertEquals(toRecords(rows, columns), [
    { bayi: 'D001', tutar: '12.5', tarih: '2026-01-02' },
    { bayi: 'D002', tutar: null, tarih: null },
  ]);
});
