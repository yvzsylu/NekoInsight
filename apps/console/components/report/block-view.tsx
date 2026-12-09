'use client';

import { AlertTriangle, Inbox } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import type { BlockResult, ReportBlock } from '@/lib/report/schema';
import { ChartView } from './chart-view';
import { KpiCard } from './kpi-card';
import { TableView } from './table-view';

export function blockTitle(block: ReportBlock): string {
  return block.type === 'kpi' ? block.label : block.title;
}

/** One report block with its loading (no result yet), error and empty states. */
export function BlockView({ block, result, actions }: { block: ReportBlock; result?: BlockResult; actions?: ReactNode }) {
  const t = useTranslations('report');

  if (!result) {
    return block.type === 'kpi'
      ? <Skeleton className="h-32 rounded-card" aria-label={blockTitle(block)} />
      : <Skeleton className="h-80 rounded-card" aria-label={blockTitle(block)} />;
  }
  if (block.type === 'kpi' && !result.error && result.rows.length > 0) {
    return <KpiCard block={block} result={result} />;
  }

  let body: ReactNode;
  if (result.error) {
    body = <BlockMessage icon={<AlertTriangle className="size-4 text-warning" />} text={t('blockError')} />;
  } else if (result.rows.length === 0) {
    body = <BlockMessage icon={<Inbox className="size-4" />} text={t('blockEmpty')} />;
  } else if (block.type === 'chart') {
    body = <ChartView block={block} result={result} />;
  } else if (block.type === 'table') {
    body = <TableView result={result} columns={block.columns} />;
  }

  return (
    <section className="rounded-card border border-border bg-card p-5" aria-label={blockTitle(block)}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <h3 className={block.type === 'kpi' ? 'text-sm text-muted-foreground' : 'font-medium'}>{blockTitle(block)}</h3>
        {actions}
      </header>
      {body}
      {result.truncated && !result.error && (
        <p className="mt-3 text-xs text-muted-foreground">{t('truncated', { count: result.rows.length })}</p>
      )}
    </section>
  );
}

function BlockMessage({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-[10px] bg-muted/50 px-3 py-6 text-sm text-muted-foreground">
      {icon}
      {text}
    </div>
  );
}

/** KPIs in a responsive row, then charts and tables (charts side by side on wide screens). */
export function ReportBlocks(
  { blocks, results, blockActions }: {
    blocks: ReportBlock[];
    results: Map<string, BlockResult> | undefined;
    blockActions?: (block: ReportBlock) => ReactNode;
  },
) {
  const kpis = blocks.filter((b) => b.type === 'kpi');
  const others = blocks.filter((b) => b.type !== 'kpi');
  return (
    <div className="space-y-4">
      {kpis.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.map((b) => <BlockView key={b.id} block={b} result={results?.get(b.id)} actions={blockActions?.(b)} />)}
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {others.map((b) => (
          <div key={b.id} className={b.type === 'table' ? 'xl:col-span-2' : undefined}>
            <BlockView block={b} result={results?.get(b.id)} actions={blockActions?.(b)} />
          </div>
        ))}
      </div>
    </div>
  );
}
