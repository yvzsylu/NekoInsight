'use client';

import { Loader2, Wand2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Free-text change request for the whole report. The value is owned by the report view. */
export function RefineBar(
  { value, onChange, onSubmit, busy, inputRef }: {
    value: string;
    onChange: (value: string) => void;
    onSubmit: (instruction: string) => void;
    busy: boolean;
    inputRef: RefObject<HTMLInputElement | null>;
  },
) {
  const t = useTranslations('refine');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim().length >= 2) onSubmit(value.trim());
  };
  return (
    <form onSubmit={submit} className="flex gap-2 rounded-card border border-border bg-card p-2 shadow-sm">
      <Wand2 className="ml-2 size-4 shrink-0 self-center text-primary" aria-hidden />
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('placeholder')}
        aria-label={t('label')}
        maxLength={2000}
        disabled={busy}
        className="border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <Button type="submit" disabled={busy || value.trim().length < 2}>
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {busy ? t('working') : t('submit')}
      </Button>
    </form>
  );
}
