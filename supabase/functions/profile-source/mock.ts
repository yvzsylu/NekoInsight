/** Deterministic dictionary for LLM_PROVIDER=mock, derived from names and statistics only. */
import type { DictionaryDraft, PreparedTable } from './draft.ts';
import { looksSensitiveName } from './pii.ts';

type SemanticType = DictionaryDraft['tables'][number]['columns'][number]['semanticType'];

function humanize(name: string): string {
  return name.replaceAll('_', ' ');
}

export function semanticTypeFor(name: string, dataType: string, distinct: number, rows: number): SemanticType {
  if (/(^|_)id$|_code$|^sku$/.test(name)) return 'id';
  if (/date|time/.test(dataType) || /_(on|at|date)$/.test(name)) return 'date';
  if (/amount|price|cost|revenue|balance|limit|total/.test(name) && /int|numeric|double|real/.test(dataType)) {
    return 'money';
  }
  if (/int|numeric|double|real|decimal/.test(dataType)) return 'measure';
  if (distinct > 0 && distinct <= Math.max(50, rows * 0.05)) return 'category';
  return 'text';
}

export function mockDictionary(tables: PreparedTable[]): DictionaryDraft {
  const metrics = tables.flatMap((t) =>
    t.columns
      .filter((c) => !c.localSensitive && semanticTypeFor(c.name, c.dataType, c.distinctCount, t.rowCount) === 'money')
      .map((c) => ({
        name: `Toplam ${humanize(c.name)} (${t.name})`,
        expression: `sum(${t.name}.${c.name})`,
        description: `${t.name} tablosundaki ${humanize(c.name)} toplamı`,
      }))
  ).slice(0, 8);
  const questions = tables.flatMap((t) => [
    `${humanize(t.name)} kayıtlarının aylık dağılımı nasıl?`,
    `${humanize(t.name)} içinde en yüksek 10 kayıt hangileri?`,
  ]);
  while (questions.length < 10) questions.push(`Veri setinde son 3 ayda neler değişti? (${questions.length + 1})`);
  return {
    tables: tables.map((t) => ({
      name: t.name,
      description: `${humanize(t.name)} tablosu (${t.rowCount} satır)`,
      columns: t.columns.map((c) => ({
        name: c.name,
        description: humanize(c.name),
        semanticType: semanticTypeFor(c.name, c.dataType, c.distinctCount, t.rowCount),
        sensitive: c.localSensitive || looksSensitiveName(c.name),
      })),
    })),
    metrics,
    starterQuestions: questions.slice(0, 10),
  };
}
