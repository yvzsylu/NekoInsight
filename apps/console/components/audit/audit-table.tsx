'use client';

import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { SqlCode } from '@/components/report/sql-code';
import { EmptyState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { type AuditRow, reportIdOf, sqlOf } from '@/lib/audit/load';

const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Istanbul' });

export function AuditTable(
  { rows, names, projects }: { rows: AuditRow[]; names: Record<string, string>; projects: Record<string, string> },
) {
  const t = useTranslations('audit');
  const [open, setOpen] = useState<AuditRow | null>(null);
  const label = (action: string) => (t.has(`actions.${action}`) ? t(`actions.${action}`) : action);
  const actor = (row: AuditRow) => (row.actorId ? names[row.actorId] ?? row.actorId.slice(0, 8) : t('system'));

  if (rows.length === 0) return <EmptyState title={t('empty')} />;
  const sql = open ? sqlOf(open.details) : null;
  const reportId = open ? reportIdOf(open) : null;
  return (
    <>
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t('columns.at')}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t('columns.actor')}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t('columns.action')}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t('columns.project')}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t('columns.entity')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="cursor-pointer border-t border-border hover:bg-muted/40" onClick={() => setOpen(row)}>
                <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-muted-foreground">{dateFormat.format(new Date(row.at))}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{actor(row)}</td>
                <td className="px-4 py-2.5">
                  <button type="button" className="text-left font-medium hover:underline" onClick={(e) => { e.stopPropagation(); setOpen(row); }}>
                    {label(row.action)}
                  </button>
                  <span className="ml-2 font-mono text-[11px] text-muted-foreground">{row.action}</span>
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{row.projectId ? projects[row.projectId] ?? '–' : '–'}</td>
                <td className="max-w-48 truncate px-4 py-2.5 font-mono text-xs text-muted-foreground">{row.entity ? `${row.entity}${row.entityId ? ` · ${row.entityId.slice(0, 8)}` : ''}` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{open ? label(open.action) : t('detailTitle')}</SheetTitle>
            <SheetDescription>
              {open && `${dateFormat.format(new Date(open.at))} · ${actor(open)}${open.projectId ? ` · ${projects[open.projectId] ?? ''}` : ''}`}
            </SheetDescription>
          </SheetHeader>
          {open && (
            <div className="space-y-4 px-4 pb-8">
              <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{t('columns.action')}</dt><dd className="font-mono text-xs">{open.action}</dd>
                <dt className="text-muted-foreground">{t('columns.entity')}</dt><dd className="font-mono text-xs break-all">{open.entity ?? '–'} {open.entityId ?? ''}</dd>
              </dl>
              {reportId && (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/reports/${reportId}`}><ExternalLink className="size-4" aria-hidden />{t('openReport')}</Link>
                </Button>
              )}
              {sql && (
                <div className="space-y-1.5">
                  <p className="text-sm font-medium">{t('sql')}</p>
                  <SqlCode sql={sql} />
                </div>
              )}
              <div className="space-y-1.5">
                <p className="text-sm font-medium">{t('details')}</p>
                <pre className="max-h-96 overflow-auto rounded-[10px] border border-border bg-muted/50 p-3 font-mono text-xs leading-relaxed">
                  {JSON.stringify(open.details, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
