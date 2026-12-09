import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/states';
import { Button } from '@/components/ui/button';

export default async function ReportNotFound() {
  const t = await getTranslations();
  return (
    <div className="px-5 py-10 md:px-8">
      <EmptyState
        title={t('report.notFound')}
        action={<Button asChild variant="outline"><Link href="/reports">{t('nav.reports')}</Link></Button>}
      />
    </div>
  );
}
