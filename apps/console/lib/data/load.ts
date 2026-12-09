import type { SupabaseClient } from '@supabase/supabase-js';

export type SourceStatus = 'pending' | 'ingesting' | 'profiling' | 'ready' | 'error';
export type Semantic = 'id' | 'date' | 'category' | 'measure' | 'money' | 'text';
export const SEMANTICS: Semantic[] = ['id', 'date', 'category', 'measure', 'money', 'text'];

export interface DictColumn {
  id: string;
  name: string;
  dataType: string;
  semantic: Semantic | null;
  description: string | null;
  aiDescription: string | null;
  samples: string[];
  nullRatio: number | null;
  distinct: number | null;
  sensitive: boolean;
  aiSensitive: boolean;
}

export interface DictTable {
  id: string;
  dataSourceId: string;
  name: string;
  rowCount: number | null;
  enabled: boolean;
  approved: boolean;
  description: string | null;
  aiDescription: string | null;
  columns: DictColumn[];
}

export interface DataSource {
  id: string;
  name: string;
  kind: 'upload' | 'postgres';
  status: SourceStatus;
  statusDetail: string | null;
  tables: DictTable[];
}

export interface Metric {
  id: string;
  name: string;
  expression: string;
  description: string | null;
  approved: boolean;
  aiSuggested: boolean;
}

export interface VerifiedQuery {
  id: string;
  question: string;
  sql: string;
  createdAt: string;
  createdBy: string | null;
}

export interface DataWorkspace {
  sources: DataSource[];
  metrics: Metric[];
  verified: VerifiedQuery[];
}

/** Everything the Data page edits, read with the project admin's RLS. */
export async function loadDataWorkspace(supabase: SupabaseClient, projectId: string): Promise<DataWorkspace> {
  const [sourcesRes, metricsRes, verifiedRes] = await Promise.all([
    supabase.from('data_sources').select('id, name, kind, status, status_detail, created_at').eq('project_id', projectId)
      .order('created_at'),
    supabase.from('metrics').select('id, name, expression, description, approved, ai_suggested').eq('project_id', projectId)
      .order('name'),
    supabase.from('verified_queries').select('id, question, sql, created_at, profiles(full_name, email)')
      .eq('project_id', projectId).order('created_at', { ascending: false }),
  ]);
  const sourceIds = (sourcesRes.data ?? []).map((s) => s.id as string);
  const { data: tables } = sourceIds.length > 0
    ? await supabase.from('dataset_tables')
      .select('id, data_source_id, table_name, row_count, enabled, approved, description, ai_description, dataset_columns(id, column_name, ordinal, data_type, semantic_type, description, ai_description, sample_values, null_ratio, distinct_count, is_sensitive, ai_suggested_sensitive)')
      .in('data_source_id', sourceIds).order('table_name')
    : { data: [] };

  const toTable = (t: Record<string, unknown>): DictTable => ({
    id: t.id as string,
    dataSourceId: t.data_source_id as string,
    name: t.table_name as string,
    rowCount: t.row_count === null ? null : Number(t.row_count),
    enabled: t.enabled as boolean,
    approved: t.approved as boolean,
    description: (t.description as string | null) ?? null,
    aiDescription: (t.ai_description as string | null) ?? null,
    columns: ((t.dataset_columns as Record<string, unknown>[] | null) ?? [])
      .sort((a, b) => (a.ordinal as number) - (b.ordinal as number))
      .map((c) => ({
        id: c.id as string,
        name: c.column_name as string,
        dataType: c.data_type as string,
        semantic: (c.semantic_type as Semantic | null) ?? null,
        description: (c.description as string | null) ?? null,
        aiDescription: (c.ai_description as string | null) ?? null,
        samples: Array.isArray(c.sample_values) ? (c.sample_values as unknown[]).map(String) : [],
        nullRatio: (c.null_ratio as number | null) ?? null,
        distinct: c.distinct_count === null ? null : Number(c.distinct_count),
        sensitive: c.is_sensitive as boolean,
        aiSensitive: c.ai_suggested_sensitive as boolean,
      })),
  });
  const allTables = (tables ?? []).map(toTable);

  return {
    sources: (sourcesRes.data ?? []).map((s) => ({
      id: s.id as string,
      name: s.name as string,
      kind: s.kind as DataSource['kind'],
      status: s.status as SourceStatus,
      statusDetail: (s.status_detail as string | null) ?? null,
      tables: allTables.filter((t) => t.dataSourceId === s.id),
    })),
    metrics: (metricsRes.data ?? []).map((m) => ({
      id: m.id as string,
      name: m.name as string,
      expression: m.expression as string,
      description: (m.description as string | null) ?? null,
      approved: m.approved as boolean,
      aiSuggested: m.ai_suggested as boolean,
    })),
    verified: (verifiedRes.data ?? []).map((v) => {
      const person = (Array.isArray(v.profiles) ? v.profiles[0] : v.profiles) as { full_name: string | null; email: string } | null;
      return {
        id: v.id as string,
        question: v.question as string,
        sql: v.sql as string,
        createdAt: v.created_at as string,
        createdBy: person ? person.full_name ?? person.email : null,
      };
    }),
  };
}

/** Column edits to send: only what differs from the stored column. */
export function columnChanges(
  stored: DictColumn,
  edited: Pick<DictColumn, 'semantic' | 'description' | 'sensitive'>,
): Partial<{ semantic_type: Semantic | null; description: string | null; is_sensitive: boolean }> {
  const changes: Partial<{ semantic_type: Semantic | null; description: string | null; is_sensitive: boolean }> = {};
  const description = edited.description?.trim() ? edited.description.trim() : null;
  if (edited.semantic !== stored.semantic) changes.semantic_type = edited.semantic;
  if (description !== stored.description) changes.description = description;
  if (edited.sensitive !== stored.sensitive) changes.is_sensitive = edited.sensitive;
  return changes;
}

export const isBusy = (status: SourceStatus) => status === 'ingesting' || status === 'profiling' || status === 'pending';
