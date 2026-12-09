import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { z } from 'zod';
import { CompareView } from '@/components/report/compare-view';
import { EmptyState } from '@/components/states';
import { comparePair, loadSnapshot } from '@/lib/report/versions';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Sürüm karşılaştırma' };

const version = z.coerce.number().int().min(1).optional().catch(undefined);

export default async function ComparePage({ params, searchParams }: PageProps<'/reports/[id]/compare'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const query = await searchParams;
  const supabase = await createClient();
  const { data: rows } = await supabase.from('report_versions').select('version').eq('report_id', id);
  if (!rows || rows.length === 0) notFound();

  const pair = comparePair(rows.map((r) => r.version as number), version.parse(query.a), version.parse(query.b));
  if (!pair) {
    const t = await getTranslations('compare');
    return <div className="px-5 py-10 md:px-8"><EmptyState title={t('needTwo')} /></div>;
  }
  const [from, to] = await Promise.all(pair.map((v) => loadSnapshot(supabase, id, v)));
  if (!from || !to) notFound();
  const plain = (s: NonNullable<typeof from>) => ({ version: s.version, spec: s.spec, results: [...s.results.values()] });
  return <CompareView reportId={id} from={plain(from)} to={plain(to)} />;
}
