/** Everything the planner may know about a project (PROJECT.md §6.2 step 2). */
import type { Sql } from '../_shared/deps.ts';
import type { ProjectRole } from '../_shared/permissions.ts';
import type { GuardContext } from '../_shared/sql-guard.ts';

export type DataAccess = 'schema_only' | 'aggregates' | 'rows';

export interface ColumnContext {
  name: string;
  type: string;
  semantic: string | null;
  description: string | null;
  samples: string[];
  /** Distinct values in the column (profiling); samples hold all of them when distinct <= samples.length. */
  distinct: number | null;
  min: string | null;
  max: string | null;
}

export interface TableContext {
  name: string;
  description: string | null;
  rowCount: number | null;
  /** Columns the caller may use (sensitive ones removed unless project admin). */
  columns: ColumnContext[];
  /** All sensitive column names, for the SQL guard. */
  sensitiveColumns: string[];
}

export interface SourceContext {
  id: string;
  name: string;
  kind: 'upload' | 'postgres';
  schema: string;
  vaultSecretName: string | null;
  tables: TableContext[];
}

export interface AgentContext {
  project: { id: string; name: string; access: DataAccess };
  role: ProjectRole;
  canSeeSensitive: boolean;
  sources: SourceContext[];
  metrics: Array<{ name: string; expression: string; description: string | null }>;
  verifiedQueries: Array<{ question: string; sql: string }>;
  today: string;
}

/** Today's date in Europe/Istanbul as YYYY-MM-DD. */
export function todayIstanbul(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(now);
}

export async function loadContext(
  pool: Sql,
  projectId: string,
  role: ProjectRole,
  today: string,
): Promise<AgentContext> {
  const [project] = await pool`select id, name, llm_data_access from public.projects where id = ${projectId}`;
  if (!project) throw new Error('project not found');
  const canSeeSensitive = role === 'project_admin';
  const access = project.llm_data_access as DataAccess;

  const rows = await pool`
    select s.id as source_id, s.name as source_name, s.kind, s.schema_name, s.vault_secret_name,
           t.table_name, coalesce(t.description, t.ai_description) as table_description, t.row_count,
           c.column_name, c.data_type, c.semantic_type, coalesce(c.description, c.ai_description) as column_description,
           c.sample_values, c.distinct_count, c.min_value, c.max_value, c.is_sensitive
    from public.data_sources s
    join public.dataset_tables t on t.data_source_id = s.id and t.enabled and t.approved
    join public.dataset_columns c on c.table_id = t.id
    where s.project_id = ${projectId} and s.status = 'ready'
    order by s.created_at, t.table_name, c.ordinal`;

  const sources = new Map<string, SourceContext>();
  const tables = new Map<string, TableContext>();
  for (const row of rows) {
    let source = sources.get(row.source_id);
    if (!source) {
      source = {
        id: row.source_id,
        name: row.source_name,
        kind: row.kind,
        schema: row.schema_name,
        vaultSecretName: row.vault_secret_name,
        tables: [],
      };
      sources.set(row.source_id, source);
    }
    const tableKey = `${row.source_id}.${row.table_name}`;
    let table = tables.get(tableKey);
    if (!table) {
      table = {
        name: row.table_name,
        description: row.table_description,
        rowCount: row.row_count === null ? null : Number(row.row_count),
        columns: [],
        sensitiveColumns: [],
      };
      tables.set(tableKey, table);
      source.tables.push(table);
    }
    if (row.is_sensitive) {
      table.sensitiveColumns.push(row.column_name);
      if (!canSeeSensitive) continue;
    }
    const showValues = access !== 'schema_only' && !row.is_sensitive;
    table.columns.push({
      name: row.column_name,
      type: row.data_type,
      semantic: row.semantic_type,
      description: row.column_description,
      samples: showValues && Array.isArray(row.sample_values) ? (row.sample_values as string[]).slice(0, 20) : [],
      distinct: row.distinct_count === null ? null : Number(row.distinct_count),
      min: showValues ? row.min_value : null,
      max: showValues ? row.max_value : null,
    });
  }

  const metrics = await pool`
    select name, expression, description from public.metrics
    where project_id = ${projectId} and approved order by name limit 30`;
  const verified = await pool`
    select question, sql from public.verified_queries
    where project_id = ${projectId} order by created_at desc limit 10`;

  return {
    project: { id: project.id, name: project.name, access },
    role,
    canSeeSensitive,
    sources: [...sources.values()],
    metrics: metrics.map((m) => ({ name: m.name, expression: m.expression, description: m.description })),
    verifiedQueries: verified.map((v) => ({ question: v.question, sql: v.sql })),
    today,
  };
}

export function guardContextFor(context: AgentContext, source: SourceContext, rowCap: number): GuardContext {
  return {
    schema: source.schema,
    tables: source.tables.map((t) => ({ name: t.name, sensitiveColumns: t.sensitiveColumns })),
    canSeeSensitive: context.canSeeSensitive,
    rowCap,
  };
}

/** Compact, model-readable description of the data (goes inside <data>). */
export function describeContext(context: AgentContext): string {
  const lines: string[] = [`Today: ${context.today} (Europe/Istanbul)`];
  for (const source of context.sources) {
    lines.push(`\nDATA SOURCE id=${source.id} "${source.name}"`);
    for (const table of source.tables) {
      const rows = table.rowCount === null ? '' : ` (${table.rowCount} rows)`;
      lines.push(`TABLE ${table.name}${rows}${table.description ? ` — ${table.description}` : ''}`);
      for (const column of table.columns) {
        const parts = [`  - ${column.name} ${column.type}`];
        if (column.semantic) parts.push(`[${column.semantic}]`);
        if (column.description) parts.push(column.description);
        if (column.min !== null && column.max !== null) parts.push(`range ${column.min} … ${column.max}`);
        if (column.samples.length > 0 && (column.semantic === 'category' || column.semantic === 'text')) {
          const complete = column.distinct !== null && column.distinct <= column.samples.length;
          const shown = complete ? column.samples : column.samples.slice(0, 5);
          parts.push(
            `${complete ? 'values (complete list)' : 'values e.g.'} ${shown.map((s) => JSON.stringify(s)).join(', ')}`,
          );
        }
        lines.push(parts.join(' '));
      }
    }
  }
  if (context.metrics.length > 0) {
    lines.push('\nMETRICS (use these definitions):');
    for (const m of context.metrics) {
      lines.push(`  - ${m.name} = ${m.expression}${m.description ? ` — ${m.description}` : ''}`);
    }
  }
  if (context.verifiedQueries.length > 0) {
    lines.push('\nVERIFIED EXAMPLES:');
    for (const q of context.verifiedQueries) lines.push(`  Q: ${q.question}\n  SQL: ${q.sql}`);
  }
  return lines.join('\n');
}
