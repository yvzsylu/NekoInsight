import { type NextRequest, NextResponse } from 'next/server';
import { toCsv } from '@/lib/audit/csv';
import { parseFilters } from '@/lib/audit/filters';
import { exportAudit } from '@/lib/audit/load';
import { areaAccess } from '@/lib/guard';
import { isOrgAdmin } from '@/lib/roles';
import { createClient } from '@/lib/supabase/server';

/** CSV of the filtered audit rows. The export itself is recorded before any row leaves. */
export async function GET(request: NextRequest) {
  const { session, allowed } = await areaAccess('audit');
  if (!allowed) return NextResponse.json({ error: { code: 'forbidden' } }, { status: 403 });
  const filters = parseFilters(Object.fromEntries(request.nextUrl.searchParams));
  const scope = isOrgAdmin(session.orgRole) ? undefined : session.current?.id;
  const supabase = await createClient();
  const rows = await exportAudit(supabase, filters, scope);

  const { error } = await supabase.rpc('record_audit_export', {
    p_project_id: scope ?? filters.project ?? null,
    p_filters: { user: filters.user, project: filters.project, action: filters.action, from: filters.from, to: filters.to },
    p_rows: rows.length,
  });
  if (error) return NextResponse.json({ error: { code: error.code === '42501' ? 'forbidden' : 'internal' } }, { status: error.code === '42501' ? 403 : 500 });

  const csv = toCsv(
    ['id', 'at', 'actor_id', 'project_id', 'action', 'entity', 'entity_id', 'details'],
    rows.map((r) => [r.id, r.at, r.actorId, r.projectId, r.action, r.entity, r.entityId, r.details]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="denetim-${stamp}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
