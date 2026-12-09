'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { type AuthErrorKey, authErrorKey, safeNext } from '@/lib/auth-errors';
import { createClient } from '@/lib/supabase/client';

export function LoginForm({ next, initialError }: { next?: string; initialError?: string }) {
  const t = useTranslations('auth');
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError ? t(`errors.${initialError}`) : null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const fail = (key: AuthErrorKey) => {
    setError(t(`errors.${key}`));
    setBusy(false);
  };
  const done = () => {
    router.replace(safeNext(next));
    router.refresh();
  };

  async function signInWithPassword(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (authError) return fail(authErrorKey(authError, 'password'));
    done();
  }

  async function sendCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const address = email.trim();
    // Only existing accounts get a code: users are invited by an admin, never self-registered.
    const { error: authError } = await createClient().auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: false },
    });
    if (authError) return fail(authErrorKey(authError, 'code'));
    setCodeSentTo(address);
    setBusy(false);
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    if (!codeSentTo) return;
    setBusy(true);
    setError(null);
    const { error: authError } = await createClient().auth.verifyOtp({ email: codeSentTo, token: code, type: 'email' });
    if (authError) return fail(authErrorKey(authError, 'code'));
    done();
  }

  return (
    <div className="space-y-5">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Tabs defaultValue="password" onValueChange={() => setError(null)}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="password">{t('tabPassword')}</TabsTrigger>
          <TabsTrigger value="code">{t('tabCode')}</TabsTrigger>
        </TabsList>
        <TabsContent value="password" className="pt-4">
          <form onSubmit={signInWithPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">{t('email')}</Label>
              <Input id="email" type="email" autoComplete="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t('password')}</Label>
              <Input id="password" type="password" autoComplete="current-password" required value={password}
                onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>{busy ? t('signingIn') : t('signIn')}</Button>
          </form>
        </TabsContent>
        <TabsContent value="code" className="pt-4">
          {codeSentTo === null ? (
            <form onSubmit={sendCode} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="otp-email">{t('email')}</Label>
                <Input id="otp-email" type="email" autoComplete="email" required value={email}
                  onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>{busy ? t('sendingCode') : t('sendCode')}</Button>
            </form>
          ) : (
            <form onSubmit={verifyCode} className="space-y-4">
              <p className="text-sm text-muted-foreground">{t('codeSent', { email: codeSentTo })}</p>
              <div className="space-y-2">
                <Label htmlFor="otp-code">{t('code')}</Label>
                <InputOTP id="otp-code" maxLength={6} value={code} onChange={setCode} autoFocus>
                  <InputOTPGroup>
                    {Array.from({ length: 6 }, (_, i) => <InputOTPSlot key={i} index={i} />)}
                  </InputOTPGroup>
                </InputOTP>
              </div>
              <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
                {busy ? t('verifying') : t('verify')}
              </Button>
              <Button type="button" variant="ghost" className="w-full" onClick={() => {
                setCodeSentTo(null);
                setCode('');
              }}>
                {t('changeEmail')}
              </Button>
            </form>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
