import type { SupabaseClient } from '@supabase/supabase-js';
import { ReportRun, ReportSpec, RUN_COLUMNS } from './schema';

export interface ReportRecord {
  id: string;
  projectId: string;
  ownerId: string;
  title: string;
  currentVersion: number;
  isSaved: boolean;
}

export interface ReportState {
  report: ReportRecord;
  spec: ReportSpec | null;
  /** Latest run of the current version. */
  run: ReportRun | null;
}

/** Report, current version spec and its latest run, read with the caller's RLS. */
export async function loadReportState(supabase: SupabaseClient, reportId: string): Promise<ReportState | null> {
  const { data: report } = await supabase
    .from('reports')
    .select('id, project_id, owner_id, title, current_version, is_saved')
    .eq('id', reportId)
    .maybeSingle();
  if (!report) return null;

  const [versionRes, runRes] = await Promise.all([
    supabase.from('report_versions').select('spec').eq('report_id', reportId).eq('version', report.current_version)
      .maybeSingle(),
    supabase.from('report_runs').select(RUN_COLUMNS).eq('report_id', reportId).eq('version', report.current_version)
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const spec = ReportSpec.safeParse(versionRes.data?.spec);
  const run = ReportRun.safeParse(runRes.data);
  return {
    report: {
      id: report.id,
      projectId: report.project_id,
      ownerId: report.owner_id,
      title: report.title,
      currentVersion: report.current_version,
      isSaved: report.is_saved,
    },
    spec: spec.success ? spec.data : null,
    run: run.success ? run.data : null,
  };
}
