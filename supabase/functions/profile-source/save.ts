import type { Sql } from '../_shared/deps.ts';
import type { DictionaryDraft, PreparedTable } from './draft.ts';
import { semanticTypeFor } from './mock.ts';

export interface SaveOptions {
  dataSourceId: string;
  projectId: string;
  tables: PreparedTable[];
  draft: DictionaryDraft;
  /** dataset_tables.id by table name, dataset_columns.id by `table.column`. */
  tableIds: Map<string, string>;
  columnIds: Map<string, string>;
}

export interface SaveSummary {
  tables: number;
  columns: number;
  sensitive: number;
  metrics: number;
  questions: number;
}

/**
 * Stores the draft dictionary in one transaction. Nothing is approved here:
 * tables and AI metrics stay `approved = false` until a project admin reviews
 * them. A column the AI or the local heuristics flag becomes sensitive at once
 * (safe default); admins can clear the flag.
 */
export async function saveProfile(pool: Sql, options: SaveOptions): Promise<SaveSummary> {
  const draftTables = new Map(options.draft.tables.map((t) => [t.name, t]));
  const summary: SaveSummary = { tables: 0, columns: 0, sensitive: 0, metrics: 0, questions: 0 };
  const sensitiveNames = new Set<string>();

  await pool.begin(async (tx) => {
    for (const table of options.tables) {
      const tableId = options.tableIds.get(table.name);
      if (!tableId) continue;
      const draftTable = draftTables.get(table.name);
      const draftColumns = new Map((draftTable?.columns ?? []).map((c) => [c.name, c]));
      await tx`update public.dataset_tables
        set ai_description = ${draftTable?.description ?? null}, row_count = ${table.rowCount}
        where id = ${tableId}`;
      summary.tables += 1;
      for (const column of table.columns) {
        const columnId = options.columnIds.get(`${table.name}.${column.name}`);
        if (!columnId) continue;
        const draftColumn = draftColumns.get(column.name);
        const suggested = (draftColumn?.sensitive ?? false) || column.localSensitive;
        const semantic = draftColumn?.semanticType ??
          semanticTypeFor(column.name, column.dataType, column.distinctCount, table.rowCount);
        const [row] = await tx`update public.dataset_columns set
            ai_description = ${draftColumn?.description ?? null},
            semantic_type = ${semantic}::public.semantic_type,
            sample_values = ${tx.json(column.storedSamples)},
            null_ratio = ${column.nullRatio},
            distinct_count = ${column.distinctCount},
            min_value = ${column.storedMin},
            max_value = ${column.storedMax},
            ai_suggested_sensitive = ${suggested},
            is_sensitive = is_sensitive or ${suggested}
          where id = ${columnId}
          returning is_sensitive`;
        summary.columns += 1;
        if (row?.is_sensitive) {
          summary.sensitive += 1;
          sensitiveNames.add(column.name);
        }
      }
    }

    for (const metric of options.draft.metrics) {
      const usesSensitive = [...sensitiveNames].some((name) => new RegExp(`\\b${name}\\b`).test(metric.expression));
      if (usesSensitive) continue;
      const inserted =
        await tx`insert into public.metrics (project_id, name, expression, description, ai_suggested, approved)
        values (${options.projectId}, ${metric.name}, ${metric.expression}, ${metric.description}, true, false)
        on conflict (project_id, name) do nothing returning id`;
      summary.metrics += inserted.length;
    }

    await tx`delete from public.starter_questions where project_id = ${options.projectId}`;
    for (const question of options.draft.starterQuestions) {
      await tx`insert into public.starter_questions (project_id, question) values (${options.projectId}, ${question})`;
      summary.questions += 1;
    }
    await tx`update public.data_sources set status = 'ready', status_detail = null where id = ${options.dataSourceId}`;
  });
  return summary;
}
