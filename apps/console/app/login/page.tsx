import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LoginForm } from '@/components/auth/login-form';
import { BrandMark } from '@/components/brand';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const metadata: Metadata = { title: 'Giriş' };

const KNOWN_ERRORS = new Set(['inactive', 'noProfile']);

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const t = await getTranslations('auth');
  const params = await searchParams;
  const next = typeof params.next === 'string' ? params.next : undefined;
  const error = typeof params.error === 'string' && KNOWN_ERRORS.has(params.error) ? params.error : undefined;
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <span className="text-lg font-semibold tracking-tight">NekoInsight</span>
        </div>
        <Card className="rounded-card">
          <CardHeader>
            <CardTitle>{t('title')}</CardTitle>
            <CardDescription>{t('subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm next={next} initialError={error} />
          </CardContent>
        </Card>
        {process.env.NODE_ENV !== 'production' && <p className="text-xs text-muted-foreground">{t('demoHint')}</p>}
      </div>
    </main>
  );
}
