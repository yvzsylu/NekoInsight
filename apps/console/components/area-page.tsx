import { Construction } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { EmptyState, ForbiddenState, PageHeader } from '@/components/states';
import { areaAccess } from '@/lib/guard';
import type { NavKey } from '@/lib/nav';

/** Page frame for a console area: header, role guard, and its content (or a placeholder). */
export async function AreaPage({ area, children }: { area: NavKey; children?: ReactNode }) {
  const t = await getTranslations();
  const { allowed } = await areaAccess(area);
  return (
    <>
      <PageHeader title={t(`pages.${area}.title`)} description={t(`pages.${area}.description`)} />
      <div className="px-5 py-6 md:px-8">
        {!allowed
          ? <ForbiddenState title={t('states.forbidden')} />
          : children ?? <EmptyState icon={Construction} title={t('states.comingSoon')} />}
      </div>
    </>
  );
}
