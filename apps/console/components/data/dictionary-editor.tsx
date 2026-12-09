'use client';

import { CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { columnChanges, type DataSource, type DictColumn, type DictTable, type Semantic, SEMANTICS } from '@/lib/data/load';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

export function DictionaryEditor({ sources }: { sources: DataSource[] }) {
  const t = useTranslations('dictionary');
  const tables = sources.flatMap((s) => s.tables.map((table) => ({ source: s, table })));
  const [selected, setSelected] = useState<string | null>(tables.find((x) => !x.table.approved)?.table.id ?? tables[0]?.table.id ?? null);
  const current = tables.find((x) => x.table.id === selected);

  if (tables.length === 0) return <EmptyState title={t('noTables')} />;
  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <nav aria-label={t('tables')} className="space-y-4">
        {sources.filter((s) => s.tables.length > 0).map((source) => (
          <div key={source.id} className="space-y-1">
            <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{source.name}</p>
            <ul className="space-y-0.5">
              {source.tables.map((table) => (
                <li key={table.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(table.id)}
                    aria-current={table.id === selected ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-[10px] px-2 py-1.5 text-left text-sm hover:bg-accent/60',
                      table.id === selected && 'bg-accent font-medium',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{table.name}</span>
                    {table.approved
                      ? <CheckCircle2 className="size-4 text-success" aria-label={t('approved')} />
                      : <span className="size-2 rounded-full bg-warning" aria-label={t('notApproved')} />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {current ? <TableEditor key={current.table.id} table={current.table} /> : <EmptyState title={t('pickTable')} />}
    </div>
  );
}

type ColumnEdit = Pick<DictColumn, 'semantic' | 'description' | 'sensitive'>;

function TableEditor({ table }: { table: DictTable }) {
  const t = useTranslations('dictionary');
  const te = useTranslations('errors');
  const router = useRouter();
  const [description, setDescription] = useState(table.description ?? '');
  const [enabled, setEnabled] = useState(table.enabled);
  const [edits, setEdits] = useState<Record<string, ColumnEdit>>(() =>
    Object.fromEntries(table.columns.map((c) => [c.id, { semantic: c.semantic, description: c.description, sensitive: c.sensitive }]))
  );
  const [busy, setBusy] = useState(false);
  const edit = (id: string, patch: Partial<ColumnEdit>) => setEdits((e) => ({ ...e, [id]: { ...e[id]!, ...patch } }));

  /** Saves changed fields; optionally sets the approval flag in the same pass. */
  const save = async (approved?: boolean) => {
    setBusy(true);
    const supabase = createClient();
    const tableChanges: Record<string, unknown> = {};
    const desc = description.trim() || null;
    if (desc !== table.description) tableChanges.description = desc;
    if (enabled !== table.enabled) tableChanges.enabled = enabled;
    if (approved !== undefined && approved !== table.approved) tableChanges.approved = approved;
    const columnUpdates = table.columns
      .map((c) => ({ id: c.id, changes: columnChanges(c, edits[c.id]!) }))
      .filter((u) => Object.keys(u.changes).length > 0);
    const results = await Promise.all([
      Object.keys(tableChanges).length > 0
        ? supabase.from('dataset_tables').update(tableChanges).eq('id', table.id)
        : Promise.resolve({ error: null }),
      ...columnUpdates.map((u) => supabase.from('dataset_columns').update(u.changes).eq('id', u.id)),
    ]);
    setBusy(false);
    if (results.some((r) => r.error)) {
      toast.error(te('internal'));
      return;
    }
    toast.success(approved === true ? t('approvedToast') : t('saved'));
    router.refresh();
  };

  return (
    <section className="min-w-0 space-y-5" aria-label={table.name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-mono text-lg font-semibold">{table.name}</h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {table.rowCount !== null && <span>{t('rows', { count: table.rowCount.toLocaleString('tr-TR') })}</span>}
            {table.approved ? <Badge>{t('approved')}</Badge> : <Badge variant="outline">{t('notApproved')}</Badge>}
            {!table.enabled && <Badge variant="secondary">{t('disabled')}</Badge>}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" disabled={busy} onClick={() => void save()}>{t('save')}</Button>
          {table.approved
            ? <Button variant="secondary" disabled={busy} onClick={() => void save(false)}>{t('unapprove')}</Button>
            : <Button disabled={busy} onClick={() => void save(true)}><CheckCircle2 className="size-4" aria-hidden />{t('approve')}</Button>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`desc-${table.id}`}>{t('description')}</Label>
        <Textarea id={`desc-${table.id}`} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} />
        {table.aiDescription && table.aiDescription !== description && (
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            <span className="flex-1">{t('aiSuggestion', { text: table.aiDescription })}</span>
            <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setDescription(table.aiDescription ?? '')}>
              {t('useSuggestion')}
            </Button>
          </p>
        )}
        <div className="flex items-center gap-2 pt-1">
          <Checkbox id={`enabled-${table.id}`} checked={enabled} onCheckedChange={(c) => setEnabled(c === true)} />
          <Label htmlFor={`enabled-${table.id}`} className="font-normal">{t('enabled')}</Label>
        </div>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldAlert className="size-3.5" aria-hidden />
        {t('sensitiveHint')}
      </p>
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">{t('column')}</th>
              <th scope="col" className="px-3 py-2 font-medium">{t('semantic')}</th>
              <th scope="col" className="min-w-64 px-3 py-2 font-medium">{t('description')}</th>
              <th scope="col" className="px-3 py-2 font-medium">{t('sensitive')}</th>
              <th scope="col" className="px-3 py-2 font-medium">{t('samples')}</th>
            </tr>
          </thead>
          <tbody>
            {table.columns.map((column) => {
              const e = edits[column.id]!;
              return (
                <tr key={column.id} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <p className="font-mono text-[13px] font-medium">{column.name}</p>
                    <p className="text-xs text-muted-foreground">{column.dataType}</p>
                  </td>
                  <td className="px-3 py-2">
                    <Select value={e.semantic ?? 'none'} onValueChange={(v) => edit(column.id, { semantic: v === 'none' ? null : (v as Semantic) })}>
                      <SelectTrigger size="sm" className="w-32" aria-label={`${column.name} ${t('semantic')}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('semantics.none')}</SelectItem>
                        {SEMANTICS.map((s) => <SelectItem key={s} value={s}>{t(`semantics.${s}`)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-3 py-2">
                    <Input
                      value={e.description ?? ''}
                      onChange={(ev) => edit(column.id, { description: ev.target.value })}
                      placeholder={column.aiDescription ?? ''}
                      aria-label={`${column.name} ${t('description')}`}
                      maxLength={1000}
                      className="h-8"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5 pt-1.5">
                      <Checkbox
                        checked={e.sensitive}
                        onCheckedChange={(c) => edit(column.id, { sensitive: c === true })}
                        aria-label={`${column.name} ${t('sensitive')}`}
                      />
                      {column.aiSensitive && !column.sensitive && (
                        <ShieldAlert className="size-3.5 text-warning" aria-label={t('aiSensitive')} />
                      )}
                    </div>
                  </td>
                  <td className="max-w-72 px-3 py-2 text-xs text-muted-foreground">
                    <p className="truncate">{column.samples.slice(0, 5).join(', ') || '–'}</p>
                    <p>
                      {column.distinct !== null && t('distinct', { count: column.distinct.toLocaleString('tr-TR') })}
                      {column.nullRatio !== null && column.nullRatio > 0 && ` · ${t('nulls', { value: Math.round(column.nullRatio * 100) })}`}
                    </p>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
