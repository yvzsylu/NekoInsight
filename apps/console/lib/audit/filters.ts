import { z } from 'zod';

export const PAGE_SIZE = 50;
export const EXPORT_LIMIT = 10_000;

// Any 8-4-4-4-12 hex id: seeded fixtures use ids that are not RFC 4122 versions.
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).optional().catch(undefined);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined);

export const AuditFilters = z.object({
  user: uuid,
  project: uuid,
  action: z.string().regex(/^[a-z_]+(\.[a-z_]+)?$/).optional().catch(undefined),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  view: z.enum(['log', 'activity']).catch('log'),
});
export type AuditFilters = z.infer<typeof AuditFilters>;

/** Parses URL search params (unknown or malformed values are dropped, never trusted). */
export function parseFilters(params: Record<string, string | string[] | undefined>): AuditFilters {
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  return AuditFilters.parse({
    user: first(params.user),
    project: first(params.project),
    action: first(params.action),
    from: first(params.from),
    to: first(params.to),
    page: first(params.page) ?? 1,
    view: first(params.view) ?? 'log',
  });
}

/** Days are Istanbul calendar days (UTC+3 all year since 2016): [from 00:00, to + 1 day 00:00). */
export function timeRange(filters: Pick<AuditFilters, 'from' | 'to'>): { from?: string; to?: string } {
  const next = (d: string) => {
    const date = new Date(`${d}T00:00:00+03:00`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString();
  };
  return {
    ...(filters.from ? { from: new Date(`${filters.from}T00:00:00+03:00`).toISOString() } : {}),
    ...(filters.to ? { to: next(filters.to) } : {}),
  };
}

/** Builds the URL for a filter state (dropping defaults), optionally overriding fields. */
export function filterHref(base: string, filters: Partial<AuditFilters>, patch: Partial<AuditFilters> = {}): string {
  const merged = { ...filters, ...patch };
  const params = new URLSearchParams();
  for (const key of ['view', 'user', 'project', 'action', 'from', 'to', 'page'] as const) {
    const value = merged[key];
    if (value === undefined || (key === 'page' && value === 1) || (key === 'view' && value === 'log')) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

/** An action filter matches one action ("report.create") or a whole family ("report"). */
export function actionPattern(action: string): { exact?: string; prefix?: string } {
  return action.includes('.') ? { exact: action } : { prefix: `${action}.` };
}
