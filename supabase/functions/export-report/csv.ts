/** CSV output for exports: RFC 4180 quoting, UTF-8 BOM for Excel, formula-injection safe. */

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  // Text that a spreadsheet would run as a formula is prefixed; numbers stay numbers.
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n;]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const lines = [columns.map(csvCell).join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}

/** File name from a title: ASCII, lower case, dashes. */
export function fileName(title: string, blockId: string): string {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', İ: 'i' };
  const slug = (s: string) =>
    s.replace(/[çğıöşüİ]/gi, (ch) => map[ch.toLowerCase()] ?? map[ch] ?? ch)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
  return `${slug(title) || 'report'}-${slug(blockId) || 'block'}.csv`;
}
