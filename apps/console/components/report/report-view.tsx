'use client';

import { AlertTriangle, Lightbulb, Sparkle, ThumbsDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AgentError, type AgentRequest, callReportAgent } from '@/lib/report/api';
import type { ReportState } from '@/lib/report/load';
import { type BlockResult, isActive } from '@/lib/report/schema';
import { useReport } from '@/lib/report/use-report';
import { createClient } from '@/lib/supabase/client';
import { AiDetails } from './ai-details';
import { BlockMenu } from './block-menu';
import { ReportBlocks } from './block-view';
import { Clarification } from './clarification';
import { FeedbackButtons } from './feedback-buttons';
import { Narrative } from './narrative';
import { PromoteDialog } from './promote-dialog';
import { CsvButton, PrintButton, RerunButton } from './report-actions';
import { RefineBar } from './refine-bar';
import { SaveButton } from './save-button';
import { ScheduleDialog } from './schedule-dialog';
import { StepTimeline } from './step-timeline';
import { VersionsPanel } from './versions-panel';

export interface ReportViewer {
  userId: string;
  /** Owner (analyst+) or project admin: may refine, revert, answer and save. */
  canChange: boolean;
  /** Analyst+ on the project: may schedule the report for themselves. */
  canSchedule: boolean;
  isProjectAdmin: boolean;
}

export function ReportView({ initial, viewer }: { initial: ReportState; viewer: ReportViewer }) {
  const { canChange } = viewer;
  const t = useTranslations('report');
  const tr = useTranslations('refine');
  const te = useTranslations('errors');
  const { state, reload } = useReport(initial);
  const [busy, setBusy] = useState(false);
  const [refineText, setRefineText] = useState('');
  const refineInput = useRef<HTMLInputElement>(null);
  const hasPositive = usePositiveRating(state.report.id, viewer.isProjectAdmin);
  const [ratedUp, setRatedUp] = useState(false);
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
      if (body.action === 'refine') setRefineText('');
      await reload();
    } catch (error) {
      toast.error(te(error instanceof AgentError ? error.code : 'internal'));
    } finally {
      setBusy(false);
    }
  }

  const blocks = spec?.blocks ?? [];
  const narrative = run?.result?.narrative ?? spec?.narrative;
  const suggestions = run?.result?.suggestions ?? spec?.suggestions;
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
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <RerunButton reportId={report.id} disabled={active || busy || !spec || blocks.length === 0} onDone={() => void reload()} />
          <VersionsPanel
            reportId={report.id}
            currentVersion={report.currentVersion}
            canChange={canChange}
            busy={busy || active}
            onRevert={(version) => void send({ action: 'revert', reportId: report.id, version })}
          />
          {canChange && <SaveButton reportId={report.id} initialSaved={report.isSaved} />}
          {viewer.isProjectAdmin && (hasPositive || ratedUp) && spec && results && status === 'succeeded' && (
            <PromoteDialog spec={spec} results={results} projectId={report.projectId} userId={viewer.userId} />
          )}
          {viewer.canSchedule && status === 'succeeded' && <ScheduleDialog reportId={report.id} userId={viewer.userId} />}
          {blocks.length > 0 && !active && <AiDetails blocks={blocks} results={results} run={run} />}
          {status === 'succeeded' && <PrintButton />}
        </div>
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
            {spec.assumptions.map((a) => (
              <li key={a}>
                {a}
                {canChange && (
                  <Button
                    variant="link"
                    size="sm"
                    className="ml-1 h-auto p-0 text-xs"
                    onClick={() => {
                      setRefineText(tr('notRightPrefill', { assumption: a }));
                      refineInput.current?.focus();
                    }}
                  >
                    <ThumbsDown className="size-3" aria-hidden />
                    {tr('notRight')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {blocks.length > 0 && (
        <ReportBlocks
          blocks={blocks}
          results={active ? undefined : results}
          blockActions={status === 'succeeded' && run
            ? (block) => (
              <div className="flex items-center print:hidden">
                {block.type !== 'kpi' && results?.get(block.id) && !results.get(block.id)!.error && (
                  <CsvButton runId={run.id} blockId={block.id} />
                )}
                {canChange && (
                  <BlockMenu
                    block={block}
                    busy={busy}
                    onRefine={(instruction) => void send({ action: 'refine_block', reportId: report.id, blockId: block.id, instruction })}
                  />
                )}
              </div>
            )
            : undefined}
        />
      )}

      {status === 'succeeded' && (
        <section className="space-y-3 rounded-card border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 font-medium">
            <Sparkle className="size-4 text-primary" aria-hidden />
            {t('analysis')}
          </h2>
          {narrative
            ? <Narrative text={narrative} />
            : <p className="text-sm text-muted-foreground">{t('narrativeMissing')}</p>}
        </section>
      )}

      {status === 'succeeded' && run && (
        <div className="flex justify-end print:hidden">
          <FeedbackButtons runId={run.id} userId={viewer.userId} onRated={(r) => setRatedUp(r === 1)} />
        </div>
      )}

      {status === 'succeeded' && canChange && suggestions && suggestions.length > 0 && (
        <section className="space-y-2 print:hidden">
          <h2 className="text-sm font-medium text-muted-foreground">{t('suggestions')}</h2>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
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

      {canChange && (status === 'succeeded' || status === 'failed') && (
        <div className="sticky bottom-4 z-10 print:hidden">
          <RefineBar
            value={refineText}
            onChange={setRefineText}
            onSubmit={(instruction) => void send({ action: 'refine', reportId: report.id, instruction })}
            busy={busy}
            inputRef={refineInput}
          />
        </div>
      )}
    </div>
  );
}


/** For project admins: whether any run of this report was rated up (needed to promote queries). */
function usePositiveRating(reportId: string, enabled: boolean): boolean {
  const [positive, setPositive] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data: runs } = await supabase.from('report_runs').select('id').eq('report_id', reportId);
      const ids = (runs ?? []).map((r) => r.id as string);
      if (ids.length === 0) return;
      const { count } = await supabase.from('report_feedback').select('run_id', { count: 'exact', head: true })
        .in('run_id', ids).eq('rating', 1);
      if (!cancelled) setPositive((count ?? 0) > 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [reportId, enabled]);
  return positive;
}
