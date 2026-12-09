'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { createClient } from '@/lib/supabase/client';

type Step =
  | { kind: 'loading' }
  | { kind: 'enroll'; factorId: string; qr: string; secret: string }
  | { kind: 'challenge'; factorId: string };

/** TOTP enrolment for admins without a factor, otherwise a challenge that upgrades the session to aal2. */
export function MfaForm() {
  const t = useTranslations('mfa');
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: 'loading' });
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const auth = createClient().auth;
      const { data } = await auth.mfa.listFactors();
      const verified = data?.totp.find((f) => f.status === 'verified');
      if (verified) {
        if (!cancelled) setStep({ kind: 'challenge', factorId: verified.id });
        return;
      }
      // Drop half-finished enrolments so a fresh QR code is shown.
      for (const factor of data?.all.filter((f) => f.status === 'unverified') ?? []) {
        await auth.mfa.unenroll({ factorId: factor.id });
      }
      const enrolled = await auth.mfa.enroll({ factorType: 'totp', friendlyName: 'NekoInsight' });
      if (cancelled) return;
      if (enrolled.error || !enrolled.data) {
        setError(true);
        return;
      }
      setStep({ kind: 'enroll', factorId: enrolled.data.id, qr: enrolled.data.totp.qr_code, secret: enrolled.data.totp.secret });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (step.kind === 'loading') return;
    setBusy(true);
    setError(false);
    const { error: verifyError } = await createClient().auth.mfa.challengeAndVerify({ factorId: step.factorId, code });
    if (verifyError) {
      setError(true);
      setBusy(false);
      setCode('');
      return;
    }
    router.replace('/');
    router.refresh();
  }

  if (step.kind === 'loading') {
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t('loading')}>
        <Skeleton className="mx-auto size-44" />
        <Skeleton className="h-10 w-full" />
        {error && <Alert variant="destructive"><AlertDescription>{t('error')}</AlertDescription></Alert>}
      </div>
    );
  }

  return (
    <form onSubmit={verify} className="space-y-5">
      {step.kind === 'enroll' ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t('enrollBody')}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URL SVG from Supabase Auth */}
          <img src={step.qr} alt="" className="mx-auto size-44 rounded-card bg-white p-2" />
          <p className="text-xs text-muted-foreground">
            {t('secret')} <code className="font-mono break-all">{step.secret}</code>
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('challengeBody')}</p>
      )}
      {error && <Alert variant="destructive" role="alert"><AlertDescription>{t('error')}</AlertDescription></Alert>}
      <div className="space-y-2">
        <Label htmlFor="mfa-code">{t('code')}</Label>
        <InputOTP id="mfa-code" maxLength={6} value={code} onChange={setCode} autoFocus>
          <InputOTPGroup>
            {Array.from({ length: 6 }, (_, i) => <InputOTPSlot key={i} index={i} />)}
          </InputOTPGroup>
        </InputOTP>
      </div>
      <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
        {busy ? t('verifying') : t('verify')}
      </Button>
    </form>
  );
}
