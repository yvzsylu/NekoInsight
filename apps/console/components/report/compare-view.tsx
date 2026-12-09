'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { BlockResult, ReportSpec } from '@/lib/report/schema';
import { type BlockChange, diffSpecs } from '@/lib/report/versions';
import { ReportBlocks } from './block-view';

export interface SnapshotData {
  version: number;
  spec: ReportSpec;
  results: BlockResult[];
}

const CHANGE_VARIANT: Record<BlockChange, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  added: 'default',
  changed: 'secondary',
  removed: 'destructive',
  same: 'outline',
};

/** Two versions side by side, with a block-level summary of what changed. */
export function CompareView({ reportId, from, to }: { reportId: string; from: SnapshotData; to: SnapshotData }) {
  const t = useTranslations('compare');
  const diff = useMemo(() => diffSpecs(from.spec, to.spec), [from.spec, to.spec]);
  const changed = diff.blocks.filter((b) => b.change !== 'same');

  return (
    <div className="space-y-6 px-5 py-6 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title', { a: from.version, b: to.version })}</h1>
        <Button asChild variant="outline" size="sm">
          <Link href={`/reports/${reportId}`}><ArrowLeft className="size-4" aria-hidden />{t('back')}</Link>
        </Button>
      </div>

      <section className="space-y-2 rounded-card border border-border bg-card p-4 text-sm">
        <h2 className="font-medium">{t('summary')}</h2>
        {diff.titleChanged && <p>{t('titleChanged')}: “{from.spec.title}” → “{to.spec.title}”</p>}
        {changed.length === 0 && !diff.titleChanged && <p className="text-muted-foreground">{t('noChanges')}</p>}
        <ul className="flex flex-wrap gap-2">
          {changed.map((b) => (
            <li key={b.id}>
              <Badge variant={CHANGE_VARIANT[b.change]}>{t(`changes.${b.change}`)}: {b.title}</Badge>
            </li>
          ))}
        </ul>
        {diff.assumptionsAdded.map((a) => <p key={`+${a}`} className="text-success">+ {t('assumptionAdded')}: {a}</p>)}
        {diff.assumptionsRemoved.map((a) => <p key={`-${a}`} className="text-muted-foreground line-through">{t('assumptionRemoved')}: {a}</p>)}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        {[from, to].map((snapshot) => (
          <section key={snapshot.version} className="min-w-0 space-y-3" aria-label={`v${snapshot.version}`}>
            <h2 className="flex items-center gap-2 font-medium">
              <Badge variant="outline">v{snapshot.version}</Badge>
              <span className="truncate">{snapshot.spec.title}</span>
            </h2>
            {snapshot.results.length === 0
              ? <p className="rounded-card border border-dashed border-border p-6 text-sm text-muted-foreground">{t('noResults')}</p>
              : <SnapshotBlocks snapshot={snapshot} />}
          </section>
        ))}
      </div>
    </div>
  );
}

function SnapshotBlocks({ snapshot }: { snapshot: SnapshotData }) {
  const results = useMemo(() => new Map(snapshot.results.map((r) => [r.blockId, r])), [snapshot.results]);
  return <ReportBlocks blocks={snapshot.spec.blocks} results={results} />;
}
