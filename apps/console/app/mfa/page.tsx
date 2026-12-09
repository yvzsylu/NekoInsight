import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { MfaForm } from '@/components/auth/mfa-form';
import { BrandMark } from '@/components/brand';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getSession } from '@/lib/session';

export const metadata: Metadata = { title: 'İki adımlı doğrulama' };

export default async function MfaPage() {
  const session = await getSession();
  if (!session.mfaRequired || session.aal === 'aal2') redirect('/');
  const t = await getTranslations('mfa');
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <BrandMark size={40} />
        <Card className="rounded-card">
          <CardHeader>
            <CardTitle>{t('title')}</CardTitle>
          </CardHeader>
          <CardContent>
            <MfaForm />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
