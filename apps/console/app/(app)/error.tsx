'use client';

import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EmptyState } from '@/components/states';
import { Button } from '@/components/ui/button';

export default function AreaError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('states');
  return (
    <div className="px-5 py-10 md:px-8">
      <EmptyState icon={AlertTriangle} title={t('error')} action={<Button onClick={reset}>{t('retry')}</Button>} />
    </div>
  );
}
