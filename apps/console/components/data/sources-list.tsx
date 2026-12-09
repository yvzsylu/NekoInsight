'use client';

import { Database, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { type DataSource, isBusy } from '@/lib/data/load';
import { AgentError, callFunction } from '@/lib/report/api';
import { cn } from '@/lib/utils';

const STATUS_CLASS: Record<DataSource['status'], string> = {
  ready: 'bg-success/10 text-success',
  error: 'bg-destructive/10 text-destructive',
  pending: 'bg-muted text-muted-foreground',
  ingesting: 'bg-accent text-accent-foreground',
  profiling: 'bg-accent text-accent-foreground',
};

export function SourcesList({ sources }: { sources: DataSource[] }) {
  const t = useTranslations('data');
  const te = useTranslations('errors');
  const router = useRouter();
  const [profiling, setProfiling] = useState<string | null>(null);
  const anyBusy = sources.some((s) => isBusy(s.status));

  // Ingestion or profiling started elsewhere (another tab, a teammate): refresh until it settles.
  useEffect(() => {
    if (!anyBusy) return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [anyBusy, router]);

  const reprofile = async (id: string) => {
    setProfiling(id);
    try {
      await callFunction('profile-source', { dataSourceId: id });
      toast.success(t('reprofiled'));
    } catch (error) {
      toast.error(te(error instanceof AgentError ? error.code : 'internal'));
    } finally {
      setProfiling(null);
      router.refresh();
    }
  };

  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {sources.map((s) => {
        const Icon = s.kind === 'upload' ? FileSpreadsheet : Database;
        const approved = s.tables.filter((x) => x.approved).length;
        return (
          <li key={s.id} className="flex flex-col gap-3 rounded-card border border-border bg-card p-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-accent text-primary"><Icon className="size-4" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.name}</p>
                <p className="text-xs text-muted-foreground">{t(`kind.${s.kind}`)} · {t('tables', { count: s.tables.length })}</p>
              </div>
              <span className={cn('rounded-chip px-2 py-0.5 text-xs font-medium', STATUS_CLASS[s.status])}>{t(`status.${s.status}`)}</span>
            </div>
            {s.status === 'error' && s.statusDetail && <p className="text-xs text-destructive">{s.statusDetail}</p>}
            <div className="mt-auto flex items-center justify-between gap-2">
              <Badge variant={approved === s.tables.length && approved > 0 ? 'secondary' : 'outline'}>
                {t('approvedTables', { approved, total: s.tables.length })}
              </Badge>
              <Button variant="ghost" size="sm" disabled={isBusy(s.status) || profiling !== null} onClick={() => void reprofile(s.id)}>
                <RefreshCw className={cn('size-4', profiling === s.id && 'animate-spin')} aria-hidden />
                {profiling === s.id ? t('reprofiling') : t('reprofile')}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
