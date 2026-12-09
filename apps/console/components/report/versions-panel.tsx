'use client';

import { GitCompareArrows, History, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { compareHref, toggleCompare } from '@/lib/report/compare-selection';
import { loadVersions, type VersionEntry } from '@/lib/report/versions';
import { createClient } from '@/lib/supabase/client';

const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

export function VersionsPanel(
  { reportId, currentVersion, canChange, busy, onRevert }: {
    reportId: string;
    currentVersion: number;
    canChange: boolean;
    busy: boolean;
    onRevert: (version: number) => void;
  },
) {
  const t = useTranslations('versions');
  const tr = useTranslations('refine');
  const [versions, setVersions] = useState<VersionEntry[] | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [confirm, setConfirm] = useState<number | null>(null);
  const href = compareHref(reportId, selected);

  const load = async () => {
    setVersions(null);
    setVersions(await loadVersions(createClient(), reportId));
  };

  return (
    <Sheet onOpenChange={(open) => open && void load()}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <History className="size-4" aria-hidden />
          {t('open')}
          <Badge variant="secondary" className="ml-0.5 tabular-nums">{currentVersion}</Badge>
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{t('title')}</SheetTitle>
          <SheetDescription>{t('description')}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-8">
          {versions === null
            ? (
              <div className="space-y-3" aria-label={t('loading')} aria-busy="true">
                <Skeleton className="h-16" />
                <Skeleton className="h-16" />
              </div>
            )
            : (
              <>
                {versions.length > 1 && (
                  <div className="flex items-center justify-between gap-2 rounded-[10px] bg-muted/50 p-2 pl-3 text-xs text-muted-foreground">
                    {t('compareHint')}
                    {href
                      ? (
                        <Button asChild size="sm">
                          <Link href={href}><GitCompareArrows className="size-4" aria-hidden />{t('compare')}</Link>
                        </Button>
                      )
                      : <Button size="sm" disabled><GitCompareArrows className="size-4" aria-hidden />{t('compare')}</Button>}
                  </div>
                )}
                {versions.length <= 1 && <p className="text-sm text-muted-foreground">{t('empty')}</p>}
                <ol className="relative space-y-3 border-l border-border pl-5">
                  {versions.map((v) => (
                    <li key={v.version} className="relative">
                      <span
                        className={`absolute top-1.5 -left-[25px] size-2.5 rounded-full ring-4 ring-background ${v.version === currentVersion ? 'bg-primary' : 'bg-border'}`}
                        aria-hidden
                      />
                      <div className="flex items-start gap-2">
                        {versions.length > 1 && (
                          <Checkbox
                            className="mt-0.5"
                            checked={selected.includes(v.version)}
                            onCheckedChange={() => setSelected((s) => toggleCompare(s, v.version))}
                            aria-label={t('select', { version: v.version })}
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="flex items-center gap-2 text-sm font-medium">
                            v{v.version}
                            {v.version === currentVersion && <Badge>{t('current')}</Badge>}
                          </p>
                          <p className="text-sm">{v.changeSummary ?? (v.version === 1 ? t('first') : v.instruction)}</p>
                          {v.version > 1 && v.changeSummary && (
                            <p className="line-clamp-2 text-xs text-muted-foreground">“{v.instruction}”</p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {t('by', { name: v.createdBy ?? '–', date: dateFormat.format(new Date(v.createdAt)) })}
                          </p>
                          {canChange && v.version !== currentVersion && (
                            <Button variant="ghost" size="sm" className="-ml-2 h-7" disabled={busy} onClick={() => setConfirm(v.version)}>
                              <RotateCcw className="size-3.5" aria-hidden />
                              {t('revert')}
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}
        </div>
        <Dialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('revertTitle', { version: confirm ?? 0 })}</DialogTitle>
              <DialogDescription>{t('revertBody', { version: confirm ?? 0 })}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setConfirm(null)}>{tr('cancel')}</Button>
              <Button
                onClick={() => {
                  if (confirm !== null) onRevert(confirm);
                  setConfirm(null);
                }}
              >
                {t('revert')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
