'use client';

import { CalendarClock, FileText, Search } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { filterLibrary, type LibraryReport, type OwnerFilter } from '@/lib/report/library';
import { cn } from '@/lib/utils';

const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

const STATUS_CLASS: Record<string, string> = {
  succeeded: 'bg-success/10 text-success',
  failed: 'bg-destructive/10 text-destructive',
  running: 'bg-accent text-accent-foreground',
  queued: 'bg-muted text-muted-foreground',
  needs_clarification: 'bg-warning/10 text-warning',
};

export function ReportLibrary(
  { reports, userId, scheduled, canAsk }: { reports: LibraryReport[]; userId: string; scheduled: string[]; canAsk: boolean },
) {
  const t = useTranslations('library');
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState<OwnerFilter>('all');
  const shown = useMemo(() => filterLibrary(reports, query, owner, userId), [reports, query, owner, userId]);
  const scheduledSet = useMemo(() => new Set(scheduled), [scheduled]);

  if (reports.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title={t('empty')}
        body={canAsk ? t('emptyAnalyst') : t('emptyViewer')}
        action={canAsk ? <Button asChild><Link href="/ask">{t('ask')}</Link></Button> : undefined}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('search')}
            className="pl-9"
            type="search"
          />
        </div>
        <Tabs value={owner} onValueChange={(v) => setOwner(v as OwnerFilter)} aria-label={t('filter')}>
          <TabsList>
            <TabsTrigger value="all">{t('all')}</TabsTrigger>
            {canAsk && <TabsTrigger value="mine">{t('mine')}</TabsTrigger>}
            <TabsTrigger value="saved">{t('saved')}</TabsTrigger>
          </TabsList>
        </Tabs>
        <span className="text-sm text-muted-foreground tabular-nums">{t('count', { count: shown.length })}</span>
      </div>

      {shown.length === 0
        ? <EmptyState icon={Search} title={t('noMatch')} />
        : (
          <div className="overflow-x-auto rounded-card border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('report')}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('owner')}</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">{t('lastRun')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link href={`/reports/${r.id}`} className="font-medium hover:underline">{r.title}</Link>
                      <span className="ml-2 inline-flex gap-1 align-middle">
                        <Badge variant="outline" className="tabular-nums">v{r.currentVersion}</Badge>
                        {r.isSaved && <Badge variant="secondary">{t('savedBadge')}</Badge>}
                        {scheduledSet.has(r.id) && (
                          <Badge variant="secondary"><CalendarClock className="size-3" aria-hidden />{t('scheduled')}</Badge>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{r.ownerName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.lastRun
                        ? (
                          <span className="flex items-center gap-2">
                            <span className={cn('rounded-chip px-2 py-0.5 text-xs font-medium', STATUS_CLASS[r.lastRun.status])}>
                              {t(`status.${r.lastRun.status}`)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {dateFormat.format(new Date(r.lastRun.at))} · {t(`trigger.${r.lastRun.trigger}`)}
                            </span>
                          </span>
                        )
                        : <span className="text-xs text-muted-foreground">{t('never')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}
