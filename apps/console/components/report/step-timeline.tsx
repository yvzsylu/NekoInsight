'use client';

import { Check, CircleDashed, Loader2, MinusCircle, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatDuration } from '@/lib/report/format';
import type { RunStatus } from '@/lib/report/schema';
import { buildTimeline, type TimelineItem, timelineProgress } from '@/lib/report/steps';
import type { RunStep } from '@/lib/report/schema';
import { cn } from '@/lib/utils';

/** Live progress of a run, fed by Realtime updates of report_runs.steps. */
export function StepTimeline({ steps, status }: { steps: RunStep[]; status: RunStatus }) {
  const t = useTranslations('report.steps');
  const items = buildTimeline(steps, status);
  const { done, total } = timelineProgress(items);
  const title = status === 'succeeded'
    ? t('titleDone')
    : status === 'failed'
    ? t('titleFailed')
    : status === 'needs_clarification'
    ? t('titleClarify')
    : t('title');

  return (
    <section className="rounded-card border border-border bg-card p-5" aria-live="polite" aria-busy={status === 'running' || status === 'queued'}>
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="font-medium">{title}</h2>
        <span className="rounded-chip bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground tabular-nums">
          {t('progress', { done, total })}
        </span>
      </header>
      <ol className="space-y-3">
        {items.map((item) => <TimelineRow key={item.key} item={item} />)}
      </ol>
    </section>
  );
}

function TimelineRow({ item }: { item: TimelineItem }) {
  const t = useTranslations('report.steps');
  return (
    <li className="flex items-start gap-3">
      <StatusIcon status={item.status} />
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm', item.status === 'pending' && 'text-muted-foreground', item.status === 'running' && 'font-medium')}>
          {t(item.key)}
        </p>
        {(item.status === 'skipped' || item.status === 'failed') && (
          <p className="text-xs text-muted-foreground">{t(item.status)}</p>
        )}
      </div>
      {item.durationMs !== undefined && item.status !== 'pending' && (
        <span className="rounded-chip bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
          {formatDuration(item.durationMs)}
        </span>
      )}
    </li>
  );
}

function StatusIcon({ status }: { status: TimelineItem['status'] }) {
  const base = 'mt-0.5 size-4 shrink-0';
  switch (status) {
    case 'done':
      return <Check className={cn(base, 'text-success')} aria-hidden />;
    case 'running':
      return <Loader2 className={cn(base, 'animate-spin text-primary motion-reduce:animate-none')} aria-hidden />;
    case 'failed':
      return <X className={cn(base, 'text-destructive')} aria-hidden />;
    case 'skipped':
      return <MinusCircle className={cn(base, 'text-muted-foreground')} aria-hidden />;
    case 'pending':
      return <CircleDashed className={cn(base, 'text-muted-foreground/60')} aria-hidden />;
  }
}
