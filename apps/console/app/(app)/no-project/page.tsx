import { FolderX } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/states';

export default async function NoProjectPage() {
  const t = await getTranslations('project');
  return (
    <div className="px-5 py-10 md:px-8">
      <EmptyState icon={FolderX} title={t('none')} body={t('noneHint')} />
    </div>
  );
}
