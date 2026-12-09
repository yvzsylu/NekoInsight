'use client';

import { AlertTriangle, Lightbulb, Sparkle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AgentError, type AgentRequest, callReportAgent } from '@/lib/report/api';
import type { ReportState } from '@/lib/report/load';
import { type BlockResult, isActive } from '@/lib/report/schema';
import { useReport } from '@/lib/report/use-report';
import { AiDetails } from './ai-details';
import { ReportBlocks } from './block-view';
import { Clarification } from './clarification';
import { Narrative } from './narrative';
import { StepTimeline } from './step-timeline';

export function ReportView({ initial, canChange }: { initial: ReportState; canChange: boolean }) {
  const t = useTranslations('report');
  const te = useTranslations('errors');
  const { state, reload } = useReport(initial);
  const [busy, setBusy] = useState(false);
  const { report, spec, run } = state;
  const status = run?.status ?? 'queued';
  const active = isActive(status);

  const results = useMemo(() => {
    if (!run?.result || active) return undefined;
    return new Map<string, BlockResult>(run.result.blocks.map((r) => [r.blockId, r]));
  }, [run, active]);

  async function send(body: AgentRequest) {
    setBusy(true);
    try {
      await callReportAgent(body);
      await reload();
    } catch (error) {
      toast.error(te(error instanceof AgentError ? error.code : 'internal'));
    } finally {
      setBusy(false);
    }
  }

  const blocks = spec?.blocks ?? [];
  const showTimeline = active || status === 'failed';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-5 py-6 md:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{spec?.title ?? report.title}</h1>
            <Badge variant="outline">{t('version', { version: report.currentVersion })}</Badge>
          </div>
          {spec && <p className="text-sm text-muted-foreground"><span className="sr-only">{t('question')}: </span>{spec.question}</p>}
        </div>
        {blocks.length > 0 && !active && <AiDetails blocks={blocks} results={results} run={run} />}
      </header>

      {showTimeline && <StepTimeline steps={run?.steps ?? []} status={status} />}

      {status === 'failed' && (
        <div role="alert" className="flex items-start gap-3 rounded-card border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="font-medium">{t('runFailed')}</p>
            <p className="text-muted-foreground">{t('runFailedHint')}</p>
          </div>
        </div>
      )}

      {status === 'needs_clarification' && spec?.clarification && (
        <Clarification
          question={spec.clarification.question}
          options={spec.clarification.options}
          canAnswer={canChange}
          busy={busy}
          onAnswer={(answer) => send({ action: 'answer_clarification', reportId: report.id, answer })}
        />
      )}

      {spec && spec.assumptions.length > 0 && !active && (
        <section className="rounded-card border border-border bg-muted/30 p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-medium">
            <Lightbulb className="size-4 text-warning" aria-hidden />
            {t('assumptions')}
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {spec.assumptions.map((a) => <li key={a}>{a}</li>)}
          </ul>
        </section>
      )}

      {blocks.length > 0 && <ReportBlocks blocks={blocks} results={active ? undefined : results} />}

      {status === 'succeeded' && (
        <section className="space-y-3 rounded-card border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 font-medium">
            <Sparkle className="size-4 text-primary" aria-hidden />
            {t('analysis')}
          </h2>
          {spec?.narrative
            ? <Narrative text={spec.narrative} />
            : <p className="text-sm text-muted-foreground">{t('narrativeMissing')}</p>}
        </section>
      )}

      {status === 'succeeded' && canChange && spec?.suggestions && spec.suggestions.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t('suggestions')}</h2>
          <div className="flex flex-wrap gap-2">
            {spec.suggestions.map((s) => (
              <Button
                key={s}
                variant="secondary"
                size="sm"
                className="rounded-chip"
                disabled={busy}
                onClick={() => send({ action: 'refine', reportId: report.id, instruction: s })}
              >
                {s}
              </Button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
