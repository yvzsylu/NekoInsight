import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ConnectDialog } from '@/components/data/connect-dialog';
import { CsvUploadDialog } from '@/components/data/csv-upload-dialog';
import { DictionaryEditor } from '@/components/data/dictionary-editor';
import { MetricsEditor } from '@/components/data/metrics-editor';
import { SourcesList } from '@/components/data/sources-list';
import { VerifiedQueries } from '@/components/data/verified-queries';
import { EmptyState, ForbiddenState, PageHeader } from '@/components/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { loadDataWorkspace } from '@/lib/data/load';
import { areaAccess } from '@/lib/guard';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Veri' };

export default async function DataPage() {
  const t = await getTranslations();
  const { session, allowed } = await areaAccess('data');
  const project = session.current;
  const header = <PageHeader title={t('pages.data.title')} description={t('pages.data.description')}
    actions={allowed && project ? <div className="flex gap-2"><ConnectDialog projectId={project.id} /><CsvUploadDialog projectId={project.id} /></div> : undefined} />;

  if (!allowed || !project) {
    return <>{header}<div className="px-5 py-6 md:px-8"><ForbiddenState title={t('states.forbidden')} /></div></>;
  }
  const data = await loadDataWorkspace(await createClient(), project.id);
  return (
    <>
      {header}
      <div className="space-y-8 px-5 py-6 md:px-8">
        <section className="space-y-3">
          <h2 className="font-medium">{t('data.sources')}</h2>
          {data.sources.length === 0
            ? <EmptyState title={t('data.noSources')} body={t('data.noSourcesHint')} />
            : <SourcesList sources={data.sources} />}
        </section>
        <Tabs defaultValue="dictionary">
          <TabsList>
            <TabsTrigger value="dictionary">{t('data.tabs.dictionary')}</TabsTrigger>
            <TabsTrigger value="metrics">{t('data.tabs.metrics')}</TabsTrigger>
            <TabsTrigger value="verified">{t('data.tabs.verified')}</TabsTrigger>
          </TabsList>
          <TabsContent value="dictionary" className="pt-4"><DictionaryEditor sources={data.sources} /></TabsContent>
          <TabsContent value="metrics" className="pt-4"><MetricsEditor projectId={project.id} metrics={data.metrics} /></TabsContent>
          <TabsContent value="verified" className="pt-4"><VerifiedQueries queries={data.verified} /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}
