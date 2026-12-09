'use client';

import { MessageCircleQuestion } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** The AI's clarifying question with one-tap options or a free answer. */
export function Clarification(
  { question, options, canAnswer, busy, onAnswer }: {
    question: string;
    options: string[];
    canAnswer: boolean;
    busy: boolean;
    onAnswer: (answer: string) => void;
  },
) {
  const t = useTranslations('report');
  const [other, setOther] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (other.trim().length >= 2) onAnswer(other.trim());
  };
  return (
    <section className="space-y-4 rounded-card border border-primary/30 bg-accent/40 p-5">
      <div className="flex items-start gap-3">
        <MessageCircleQuestion className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="space-y-1">
          <h2 className="font-medium">{t('clarifyTitle')}</h2>
          <p className="text-sm">{question}</p>
        </div>
      </div>
      {canAnswer ? (
        <>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <Button key={option} variant="outline" size="sm" disabled={busy} onClick={() => onAnswer(option)}>
                {option}
              </Button>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2">
            <Input
              value={other}
              onChange={(e) => setOther(e.target.value)}
              placeholder={t('clarifyOther')}
              aria-label={t('clarifyOther')}
              maxLength={2000}
            />
            <Button type="submit" disabled={busy || other.trim().length < 2}>{t('clarifySend')}</Button>
          </form>
        </>
      ) : <p className="text-sm text-muted-foreground">{t('clarifyWaiting')}</p>}
    </section>
  );
}
