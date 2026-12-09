import type { SupabaseClient } from '@supabase/supabase-js';
import { actionPattern, type AuditFilters, EXPORT_LIMIT, PAGE_SIZE, timeRange } from './filters';

/** PostgREST returns at most this many rows per request (supabase/config.jsonc api.max_rows). */
const API_MAX_ROWS = 1000;

export interface AuditRow {
  id: number;
  at: string;
  actorId: string | null;
  projectId: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  details: Record<string, unknown>;
}

/** audit_log rows for the filters (RLS limits what the caller sees), newest first. */
export async function queryAudit(
  supabase: SupabaseClient,
  filters: AuditFilters,
  options: { scopeProject?: string; limit?: number; offset?: number } = {},
): Promise<{ rows: AuditRow[]; total: number }> {
  let query = supabase.from('audit_log').select('id, at, actor_id, project_id, action, entity, entity_id, details', { count: 'exact' });
  const project = options.scopeProject ?? filters.project;
  if (project) query = query.eq('project_id', project);
  if (filters.user) query = query.eq('actor_id', filters.user);
  if (filters.action) {
    const pattern = actionPattern(filters.action);
    // '_' is a LIKE wildcard: escape it so 'data_source' only matches that family.
    query = pattern.exact ? query.eq('action', pattern.exact) : query.like('action', `${pattern.prefix!.replace(/_/g, '\\_')}%`);
  }
  const range = timeRange(filters);
  if (range.from) query = query.gte('at', range.from);
  if (range.to) query = query.lt('at', range.to);
  const limit = options.limit ?? PAGE_SIZE;
  const offset = options.offset ?? (filters.page - 1) * PAGE_SIZE;
  const { data, count } = await query.order('id', { ascending: false }).range(offset, offset + Math.min(limit, API_MAX_ROWS) - 1);
  return {
    total: count ?? 0,
    rows: (data ?? []).map((r) => ({
      id: Number(r.id),
      at: r.at as string,
      actorId: (r.actor_id as string | null) ?? null,
      projectId: (r.project_id as string | null) ?? null,
      action: r.action as string,
      entity: (r.entity as string | null) ?? null,
      entityId: (r.entity_id as string | null) ?? null,
      details: (r.details as Record<string, unknown> | null) ?? {},
    })),
  };
}

/** The report a row refers to, when there is one (to link from the detail drawer). */
export function reportIdOf(row: Pick<AuditRow, 'entity' | 'entityId' | 'details'>): string | null {
  if (row.entity === 'report' && row.entityId && /^[0-9a-f-]{36}$/.test(row.entityId)) return row.entityId;
  const fromDetails = row.details.reportId;
  return typeof fromDetails === 'string' && /^[0-9a-f-]{36}$/.test(fromDetails) ? fromDetails : null;
}

/** SQL carried in the details (query executions, verified queries), if any. */
export function sqlOf(details: Record<string, unknown>): string | null {
  const sql = details.sql;
  return typeof sql === 'string' && sql.trim() ? sql : null;
}

/** All rows for an export (newest first, up to EXPORT_LIMIT), fetched page by page. */
export async function exportAudit(supabase: SupabaseClient, filters: AuditFilters, scopeProject?: string): Promise<AuditRow[]> {
  const rows: AuditRow[] = [];
  while (rows.length < EXPORT_LIMIT) {
    const page = await queryAudit(supabase, filters, { scopeProject, offset: rows.length, limit: Math.min(API_MAX_ROWS, EXPORT_LIMIT - rows.length) });
    rows.push(...page.rows);
    if (page.rows.length < API_MAX_ROWS) break;
  }
  return rows;
}

export interface ActivityRow {
  userId: string;
  created: number;
  runs: number;
  refined: number;
  exported: number;
  received: number;
}

/** Per-user activity for the range (default: the last 30 days), counted under the caller's RLS. */
export async function loadActivity(supabase: SupabaseClient, filters: AuditFilters, scopeProject?: string): Promise<ActivityRow[]> {
  const range = timeRange(filters);
  const to = range.to ?? new Date(Date.now() + 60_000).toISOString();
  const from = range.from ?? new Date(Date.parse(to) - 30 * 86_400_000).toISOString();
  const { data } = await supabase.rpc('audit_activity', { p_from: from, p_to: to, p_project_id: scopeProject ?? filters.project ?? null });
  return ((data ?? []) as Array<Record<string, unknown>>)
    .map((r) => ({
      userId: r.user_id as string,
      created: Number(r.created),
      runs: Number(r.runs),
      refined: Number(r.refined),
      exported: Number(r.exported),
      received: Number(r.received),
    }))
    .filter((r) => !filters.user || r.userId === filters.user)
    .sort((a, b) => b.created + b.runs + b.refined + b.exported - (a.created + a.runs + a.refined + a.exported));
}
