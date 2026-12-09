import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AskForm } from '@/components/ask/ask-form';
import { RecentReports } from '@/components/ask/recent-reports';
import { EmptyState, ForbiddenState } from '@/components/states';
import { areaAccess } from '@/lib/guard';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Sor' };

export default async function AskPage() {
  const t = await getTranslations();
  const { session, allowed } = await areaAccess('ask');
  const project = session.current;

  let body;
  if (!allowed) {
    body = <ForbiddenState title={t('states.forbidden')} />;
  } else if (!project) {
    body = <EmptyState title={t('ask.noProject')} />;
  } else {
    const supabase = await createClient();
    const [starters, recent] = await Promise.all([
      supabase.from('starter_questions').select('question').eq('project_id', project.id).limit(10),
      supabase.from('reports').select('id, title, updated_at').eq('project_id', project.id).eq('owner_id', session.userId)
        .order('updated_at', { ascending: false }).limit(5),
    ]);
    body = (
      <div className="space-y-10">
        <AskForm projectId={project.id} starterQuestions={(starters.data ?? []).map((s) => s.question as string)} />
        <RecentReports
          reports={(recent.data ?? []).map((r) => ({ id: r.id as string, title: r.title as string, updatedAt: r.updated_at as string }))}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <div className="mb-8 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">{t('pages.ask.title')}</h1>
        <p className="text-muted-foreground">{t('pages.ask.description')}</p>
      </div>
      {body}
    </div>
  );
}
