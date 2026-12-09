'use client';

import { ArrowUp, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { AgentError, callReportAgent } from '@/lib/report/api';
import { VoiceButton } from './voice-button';

const MIN = 3;
const MAX = 2000;

export function AskForm({ projectId, starterQuestions }: { projectId: string; starterQuestions: string[] }) {
  const t = useTranslations('ask');
  const te = useTranslations('errors');
  const router = useRouter();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = question.trim().length >= MIN;

  async function ask(text: string) {
    if (text.trim().length < MIN || busy) return;
    setBusy(true);
    try {
      const { reportId } = await callReportAgent({ action: 'create', projectId, question: text.trim() });
      router.push(`/reports/${reportId}`);
    } catch (error) {
      toast.error(te(error instanceof AgentError ? error.code : 'internal'));
      setBusy(false);
    }
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(question);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void ask(question);
    }
  };

  return (
    <div className="space-y-8">
      <form onSubmit={onSubmit} className="rounded-card border border-border bg-card p-3 shadow-sm focus-within:ring-[3px] focus-within:ring-ring/30">
        <label htmlFor="question" className="sr-only">{t('label')}</label>
        <Textarea
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('placeholder')}
          maxLength={MAX}
          rows={3}
          autoFocus
          className="min-h-24 resize-none border-0 bg-transparent text-base shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <div className="flex items-center justify-between gap-2 pt-2">
          <p className="hidden text-xs text-muted-foreground sm:block">{t('hint')}</p>
          <div className="ml-auto flex items-center gap-1">
            <VoiceButton onText={setQuestion} />
            <Button type="submit" disabled={!valid || busy}>
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowUp className="size-4" aria-hidden />}
              {busy ? t('submitting') : t('submit')}
            </Button>
          </div>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">{t('starterTitle')}</h2>
        {starterQuestions.length === 0
          ? <p className="text-sm text-muted-foreground">{t('starterEmpty')}</p>
          : (
            <div className="flex flex-wrap gap-2">
              {starterQuestions.map((q) => (
                <Button
                  key={q}
                  variant="outline"
                  size="sm"
                  className="h-auto rounded-chip py-1.5 text-left whitespace-normal"
                  disabled={busy}
                  onClick={() => {
                    setQuestion(q);
                    void ask(q);
                  }}
                >
                  {q}
                </Button>
              ))}
            </div>
          )}
      </section>
    </div>
  );
}
