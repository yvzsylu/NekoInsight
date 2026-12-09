'use client';

import { Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { blockTitleOf } from '@/lib/report/blocks';
import { formatDuration, formatValue } from '@/lib/report/format';
import type { BlockResult, ReportBlock, ReportRun } from '@/lib/report/schema';
import { SqlCode } from './sql-code';

/** "What the AI did": per block the intent, SQL, rows, duration and repairs, plus run totals. */
export function AiDetails({ blocks, results, run }: { blocks: ReportBlock[]; results: Map<string, BlockResult> | undefined; run: ReportRun | null }) {
  const t = useTranslations('report');
  const d = useTranslations('report.details');
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Sparkles className="size-4" aria-hidden />
          {t('aiDetails')}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{d('title')}</SheetTitle>
          <SheetDescription>{d('description')}</SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-8">
          {run && (
            <dl className="grid grid-cols-3 gap-3 rounded-card border border-border p-4 text-sm">
              <Stat label={d('totalDuration')} value={run.duration_ms !== null ? formatDuration(run.duration_ms) : '–'} />
              <Stat label={d('rowsRead')} value={run.rows_read !== null ? formatValue(run.rows_read) : '–'} />
              <Stat label={d('tokens')} value={run.llm_tokens !== null ? formatValue(run.llm_tokens) : '–'} />
            </dl>
          )}
          {blocks.map((block) => {
            const result = results?.get(block.id);
            return (
              <article key={block.id} className="space-y-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{t(`types.${block.type}`)}</Badge>
                  <h3 className="font-medium">{blockTitleOf(block)}</h3>
                </div>
                {result && (
                  <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                    <div><dt className="inline">{d('rows')}: </dt><dd className="inline tabular-nums">{formatValue(result.rowCount)}</dd></div>
                    <div><dt className="inline">{d('duration')}: </dt><dd className="inline tabular-nums">{formatDuration(result.durationMs)}</dd></div>
                    <div><dt className="inline">{d('repairs')}: </dt><dd className="inline tabular-nums">{result.repairs.length}</dd></div>
                  </dl>
                )}
                <SqlCode sql={result?.sql ?? block.sql} />
                {result && result.repairs.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium">{d('repairs')}</p>
                    {result.repairs.map((repair, i) => (
                      <div key={i} className="space-y-2 rounded-[10px] border border-dashed border-border p-3">
                        <p className="text-xs text-muted-foreground"><span className="font-medium">{d('repairError')}:</span> {repair.error}</p>
                        <SqlCode sql={repair.sql} />
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
