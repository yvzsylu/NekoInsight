/** Name helpers for uploads; they mirror the checks in IngestFileRequest. */
const TURKISH: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u' };
const RESERVED = new Set(['nekoinsight_q']);

/** "Kampanya Bütçeleri 2026.csv" → "kampanya_butceleri_2026" (snake_case, ≤63 chars, starts with a letter). */
export function toTableName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').toLocaleLowerCase('tr');
  let name = [...base].map((c) => TURKISH[c] ?? c).join('')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (name === '') return 'tablo';
  if (!/^[a-z]/.test(name)) name = `t_${name}`;
  name = name.slice(0, 63).replace(/_+$/, '');
  if (name.startsWith('pg_') || RESERVED.has(name)) name = `t_${name}`.slice(0, 63);
  return name;
}

export function isValidTableName(name: string): boolean {
  return /^[a-z][a-z0-9_]{0,62}$/.test(name) && !name.startsWith('pg_') && !RESERVED.has(name);
}

/** "kampanya_butceleri_2026" → "Kampanya Butceleri 2026" as a default data source name. */
export function sourceNameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/[_\-.]+/g, ' ').trim();
  return (base.charAt(0).toLocaleUpperCase('tr') + base.slice(1)).slice(0, 200) || 'Yüklenen veri';
}

/** Storage path `<projectId>/<timestamp>-<safe name>.csv` (ASCII word characters only). */
export function storagePath(projectId: string, tableName: string, now = Date.now()): string {
  return `${projectId}/${now}-${tableName}.csv`;
}

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
