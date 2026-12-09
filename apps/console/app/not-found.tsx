import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/states';
import { Button } from '@/components/ui/button';

export default async function NotFound() {
  const t = await getTranslations('states');
  return (
    <main className="mx-auto max-w-lg px-6 py-24">
      <EmptyState title={t('notFound')} action={<Button asChild><Link href="/">{t('home')}</Link></Button>} />
    </main>
  );
}
