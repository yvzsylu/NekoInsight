import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ReportLibrary } from '@/components/library/report-library';
import { EmptyState, ForbiddenState, PageHeader } from '@/components/states';
import { areaAccess } from '@/lib/guard';
import { type LibraryReport, latestRunByReport } from '@/lib/report/library';
import type { RunStatus } from '@/lib/report/schema';
import { roleAtLeast } from '@/lib/roles';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Raporlar' };

type Person = { full_name: string | null; email: string };

export default async function ReportsPage() {
  const t = await getTranslations();
  const { session, allowed } = await areaAccess('reports');
  const project = session.current;
  let body;

  if (!allowed) {
    body = <ForbiddenState title={t('states.forbidden')} />;
  } else if (!project) {
    body = <EmptyState title={t('project.none')} />;
  } else {
    const supabase = await createClient();
    // RLS returns the user's own reports and the project's saved reports.
    const { data: rows } = await supabase
      .from('reports')
      .select('id, title, owner_id, is_saved, current_version, updated_at, profiles(full_name, email)')
      .eq('project_id', project.id)
      .order('updated_at', { ascending: false })
      .limit(300);
    const ids = (rows ?? []).map((r) => r.id as string);
    const [runsRes, schedulesRes] = ids.length > 0
      ? await Promise.all([
        supabase.from('report_runs').select('report_id, status, created_at, triggered_by').in('report_id', ids)
          .order('created_at', { ascending: false }).limit(2000),
        supabase.from('report_schedules').select('report_id').eq('active', true).in('report_id', ids),
      ])
      : [{ data: [] }, { data: [] }];
    const latest = latestRunByReport((runsRes.data ?? []) as Array<{ report_id: string; status: RunStatus; created_at: string; triggered_by: 'user' | 'schedule' }>);
    const reports: LibraryReport[] = (rows ?? []).map((r) => {
      const owner = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as Person | null;
      const run = latest.get(r.id as string);
      return {
        id: r.id as string,
        title: r.title as string,
        ownerId: r.owner_id as string,
        ownerName: owner?.full_name ?? owner?.email ?? '–',
        isSaved: r.is_saved as boolean,
        currentVersion: r.current_version as number,
        updatedAt: r.updated_at as string,
        lastRun: run ? { status: run.status, at: run.created_at, trigger: run.triggered_by } : null,
      };
    });
    body = (
      <ReportLibrary
        reports={reports}
        userId={session.userId}
        scheduled={(schedulesRes.data ?? []).map((s) => s.report_id as string)}
        canAsk={roleAtLeast(project.role, 'analyst')}
      />
    );
  }

  return (
    <>
      <PageHeader title={t('pages.reports.title')} description={t('pages.reports.description')} />
      <div className="px-5 py-6 md:px-8">{body}</div>
    </>
  );
}
