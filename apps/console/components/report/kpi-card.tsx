'use client';

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatValue, percentChange, toNumber } from '@/lib/report/format';
import type { BlockResult, KpiBlock } from '@/lib/report/schema';
import { useCountUp } from '@/lib/report/use-count-up';
import { cn } from '@/lib/utils';

export function KpiCard({ block, result }: { block: KpiBlock; result: BlockResult }) {
  const t = useTranslations('report');
  const row = result.rows[0] ?? {};
  const value = toNumber(row[block.valueColumn]);
  const compare = block.compareColumn ? toNumber(row[block.compareColumn]) : null;
  const animated = useCountUp(value ?? 0);
  const change = value !== null && compare !== null ? percentChange(value, compare) : null;
  // Keep the decimals of the final value while counting (no 0,0001 flicker for integers).
  const shown = value === null ? null : Number.isInteger(value) ? Math.round(animated) : animated;

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-card border border-border bg-card p-5">
      <p className="text-sm text-muted-foreground">{block.label}</p>
      <p className="text-3xl font-semibold tracking-tight tabular-nums" data-testid={`kpi-${block.id}`}>
        {shown === null ? '–' : formatValue(shown, block.format)}
      </p>
      {compare !== null && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {change !== null && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-chip px-1.5 py-0.5 font-medium tabular-nums',
                change > 0 && 'bg-success/10 text-success',
                change < 0 && 'bg-destructive/10 text-destructive',
                change === 0 && 'bg-muted text-muted-foreground',
              )}
            >
              {change > 0 ? <ArrowUpRight className="size-3" aria-hidden /> : change < 0
                ? <ArrowDownRight className="size-3" aria-hidden />
                : <Minus className="size-3" aria-hidden />}
              {formatValue(Math.abs(change), 'percent')}
            </span>
          )}
          {t('vsPrevious', { value: formatValue(compare, block.format) })}
        </p>
      )}
    </div>
  );
}
