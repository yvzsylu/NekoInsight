import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ReportView } from '@/components/report/report-view';
import { loadReportState } from '@/lib/report/load';
import { roleAtLeast } from '@/lib/roles';
import { getSession } from '@/lib/session';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Rapor' };

export default async function ReportPage({ params }: PageProps<'/reports/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [session, supabase] = await Promise.all([getSession(), createClient()]);
  const initial = await loadReportState(supabase, id);
  if (!initial) notFound();

  // Mirrors report-agent's assertCanChange: analysts change their own reports, project admins any.
  const role = session.projects.find((p) => p.id === initial.report.projectId)?.role ?? null;
  const canChange = roleAtLeast(role, 'analyst') &&
    (initial.report.ownerId === session.userId || role === 'project_admin');

  return <ReportView initial={initial} viewer={{ userId: session.userId, canChange, canSchedule: roleAtLeast(role, 'analyst'), isProjectAdmin: role === 'project_admin' }} />;
}
