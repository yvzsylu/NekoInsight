/** Markdown report of an eval run. */
import type { Row } from './compare.ts';

export interface BlockOutcome {
  id: string;
  type: string;
  sql: string;
  rowCount: number;
  repairs: number;
  error?: string;
  reason?: string;
  rows: Row[];
}

export interface QuestionOutcome {
  id: string;
  project: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  pass: boolean;
  reason: string;
  matchedBlock?: string;
  blocks: BlockOutcome[];
  expectedSql: string;
  expectedRows: Row[];
  expectedRowCount: number;
  planMs: number;
  totalMs: number;
  tokens: number;
  models: string[];
  /** Asked again after the model was unavailable (HTTP 429/503). */
  retried?: boolean;
}

export interface RunInfo {
  startedAt: string;
  provider: string;
  durationMs: number;
}

const pct = (n: number, d: number) => (d === 0 ? '–' : `${((100 * n) / d).toFixed(1)}%`);
const quantile = (values: number[], q: number) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
};
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const cell = (text: string) => text.replaceAll('|', '\\|').replaceAll('\n', ' ');
const preview = (rows: Row[]) => '```json\n' + rows.slice(0, 5).map((r) => JSON.stringify(r)).join('\n') + '\n```';

function breakdown(outcomes: QuestionOutcome[], key: (o: QuestionOutcome) => string): string[] {
  const groups = new Map<string, QuestionOutcome[]>();
  for (const o of outcomes) groups.set(key(o), [...(groups.get(key(o)) ?? []), o]);
  return [...groups].map(([name, list]) => {
    const passed = list.filter((o) => o.pass).length;
    return `| ${name} | ${passed}/${list.length} | ${pct(passed, list.length)} |`;
  });
}

export function renderReport(info: RunInfo, outcomes: QuestionOutcome[]): string {
  const passed = outcomes.filter((o) => o.pass).length;
  const models = new Map<string, number>();
  for (const o of outcomes) for (const m of o.models) models.set(m, (models.get(m) ?? 0) + 1);
  const plan = outcomes.map((o) => o.planMs);
  const total = outcomes.map((o) => o.totalMs);
  const lines = [
    '# NL→SQL eval report',
    '',
    `Run ${info.startedAt} · provider \`${info.provider}\` · ${outcomes.length} questions · ${
      seconds(info.durationMs)
    } wall time`,
    '',
    `**Accuracy: ${passed}/${outcomes.length} (${pct(passed, outcomes.length)})**`,
    '',
    'A question passes when one block of the generated report returns the same result set as the expected SQL',
    '(execution accuracy: column names ignored, numbers within 0.5 %, order checked for rankings).',
    '',
    '| Project | Passed | Accuracy |',
    '| --- | ---: | ---: |',
    ...breakdown(outcomes, (o) => o.project),
    '',
    '| Difficulty | Passed | Accuracy |',
    '| --- | ---: | ---: |',
    ...breakdown(outcomes, (o) => o.difficulty),
    '',
    `Latency: planning median ${seconds(quantile(plan, 0.5))}, p90 ${
      seconds(quantile(plan, 0.9))
    }; whole question median ${seconds(quantile(total, 0.5))}, p90 ${seconds(quantile(total, 0.9))}.`,
    `Tokens: ${outcomes.reduce((n, o) => n + o.tokens, 0).toLocaleString('en-US')} in total.`,
    `Model calls: ${
      [...models].map(([m, n]) => `\`${m}\` × ${n}`).join(', ') || '–'
    }. Retried after an unavailable model: ${outcomes.filter((o) => o.retried).length}.`,
    '',
    '## Questions',
    '',
    '| Id | Difficulty | Question | Result | Block | Repairs | Plan | Total |',
    '| --- | --- | --- | --- | --- | ---: | ---: | ---: |',
    ...outcomes.map((o) =>
      `| ${o.id} | ${o.difficulty} | ${cell(o.question)} | ${o.pass ? 'pass' : `**fail** (${cell(o.reason)})`} | ${
        o.matchedBlock ?? '–'
      } | ${o.blocks.reduce((n, b) => n + b.repairs, 0)} | ${seconds(o.planMs)} | ${seconds(o.totalMs)} |`
    ),
  ];
  const failures = outcomes.filter((o) => !o.pass);
  if (failures.length > 0) {
    lines.push('', '## Failures', '');
    for (const o of failures) {
      lines.push(`### ${o.id} — ${o.question}`, '', `Reason: ${o.reason}`, '');
      lines.push(
        'Expected SQL:',
        '```sql',
        o.expectedSql,
        '```',
        `Expected (${o.expectedRowCount} rows):`,
        preview(o.expectedRows),
        '',
      );
      for (const b of o.blocks) {
        lines.push(
          `Generated block \`${b.id}\` (${b.type}, ${b.rowCount} rows${b.error ? `, error: ${cell(b.error)}` : ''}): ${
            b.reason ?? ''
          }`,
        );
        lines.push('```sql', b.sql, '```');
        if (!b.error) lines.push(preview(b.rows));
        lines.push('');
      }
    }
  }
  return lines.join('\n') + '\n';
}
