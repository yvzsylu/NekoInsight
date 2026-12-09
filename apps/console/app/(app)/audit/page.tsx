import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ActivityTable } from '@/components/audit/activity-table';
import { AuditTable } from '@/components/audit/audit-table';
import { AuditFilterBar } from '@/components/audit/filter-bar';
import { ForbiddenState, PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { filterHref, PAGE_SIZE, parseFilters } from '@/lib/audit/filters';
import { loadActivity, queryAudit } from '@/lib/audit/load';
import { areaAccess } from '@/lib/guard';
import { isOrgAdmin } from '@/lib/roles';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Denetim' };

export default async function AuditPage({ searchParams }: PageProps<'/audit'>) {
  const t = await getTranslations();
  const { session, allowed } = await areaAccess('audit');
  if (!allowed) {
    return (
      <>
        <PageHeader title={t('pages.audit.title')} description={t('pages.audit.description')} />
        <div className="px-5 py-6 md:px-8"><ForbiddenState title={t('states.forbidden')} /></div>
      </>
    );
  }
  const filters = parseFilters(await searchParams);
  // Project admins see their current project only; org admins see the whole organization.
  const scoped = isOrgAdmin(session.orgRole) ? null : session.current;
  const supabase = await createClient();
  const [{ data: profiles }, log, activity] = await Promise.all([
    supabase.from('profiles').select('id, full_name, email'),
    filters.view === 'log' ? queryAudit(supabase, filters, { scopeProject: scoped?.id }) : Promise.resolve(null),
    filters.view === 'activity' ? loadActivity(supabase, filters, scoped?.id) : Promise.resolve(null),
  ]);
  const names = Object.fromEntries((profiles ?? []).map((p) => [p.id as string, ((p.full_name as string | null) || (p.email as string))]));
  const users = Object.entries(names).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const projects = session.projects.map((p) => ({ id: p.id, name: p.name }));
  const projectNames = Object.fromEntries(projects.map((p) => [p.id, p.name]));
  const pages = log ? Math.max(1, Math.ceil(log.total / PAGE_SIZE)) : 1;
  const tab = (view: 'log' | 'activity') => (
    <Link
      href={filterHref('/audit', { ...filters, view, page: 1 })}
      aria-current={filters.view === view ? 'page' : undefined}
      className={cn('rounded-[10px] px-3 py-1.5 text-sm font-medium', filters.view === view ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}
    >
      {t(`audit.tabs.${view}`)}
    </Link>
  );

  return (
    <>
      <PageHeader
        title={t('pages.audit.title')}
        description={t('pages.audit.description')}
        actions={(
          <Button asChild variant="outline" title={t('audit.exportHint')}>
            <a href={filterHref('/audit/export', { ...filters, view: 'log', page: 1 })} download>
              <Download className="size-4" aria-hidden />{t('audit.export')}
            </a>
          </Button>
        )}
      />
      <div className="space-y-4 px-5 py-6 md:px-8">
        <nav className="flex gap-1" aria-label={t('pages.audit.title')}>{tab('log')}{tab('activity')}</nav>
        <AuditFilterBar filters={filters} users={users} projects={projects} scopedProject={scoped ? { id: scoped.id, name: scoped.name } : null} />
        {log && (
          <>
            <AuditTable rows={log.rows} names={names} projects={projectNames} />
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{t('audit.total', { count: log.total })}</span>
              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm">
                  <Link href={filterHref('/audit', filters, { page: Math.max(1, filters.page - 1) })} aria-disabled={filters.page <= 1}
                    className={cn(filters.page <= 1 && 'pointer-events-none opacity-50')}>{t('audit.prev')}</Link>
                </Button>
                <span>{t('audit.page', { page: filters.page, pages })}</span>
                <Button asChild variant="ghost" size="sm">
                  <Link href={filterHref('/audit', filters, { page: Math.min(pages, filters.page + 1) })} aria-disabled={filters.page >= pages}
                    className={cn(filters.page >= pages && 'pointer-events-none opacity-50')}>{t('audit.next')}</Link>
                </Button>
              </div>
            </div>
          </>
        )}
        {activity && <ActivityTable rows={activity} names={names} />}
      </div>
    </>
  );
}
