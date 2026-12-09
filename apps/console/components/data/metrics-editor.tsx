'use client';

import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { Metric } from '@/lib/data/load';
import { createClient } from '@/lib/supabase/client';

interface Draft {
  name: string;
  expression: string;
  description: string;
}

const toDraft = (m?: Metric): Draft => ({ name: m?.name ?? '', expression: m?.expression ?? '', description: m?.description ?? '' });
const valid = (d: Draft) => d.name.trim().length > 0 && d.expression.trim().length > 0;

/** Business metric glossary the planner may use (approved ones only). */
export function MetricsEditor({ projectId, metrics }: { projectId: string; metrics: Metric[] }) {
  const t = useTranslations('metrics');
  const te = useTranslations('errors');
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => Object.fromEntries(metrics.map((m) => [m.id, toDraft(m)])));
  const [fresh, setFresh] = useState<Draft>(toDraft());
  const supabase = createClient();

  const done = (error: { code?: string } | null, message: string) => {
    if (error) {
      toast.error(error.code === '23505' ? t('duplicate') : te('internal'));
      return false;
    }
    toast.success(message);
    router.refresh();
    return true;
  };
  const row = (d: Draft) => ({ name: d.name.trim(), expression: d.expression.trim(), description: d.description.trim() || null });

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid(fresh)) return;
    const { error } = await supabase.from('metrics').insert({ project_id: projectId, ...row(fresh) });
    if (done(error, t('saved'))) setFresh(toDraft());
  };

  return (
    <div className="space-y-4">
      {metrics.length === 0 && <EmptyState title={t('empty')} />}
      <ul className="space-y-3">
        {metrics.map((m) => {
          const d = drafts[m.id] ?? toDraft(m);
          const set = (patch: Partial<Draft>) => setDrafts((all) => ({ ...all, [m.id]: { ...d, ...patch } }));
          return (
            <li key={m.id} className="grid gap-2 rounded-card border border-border p-3 md:grid-cols-[12rem_1fr_1fr_auto] md:items-center">
              <Input value={d.name} onChange={(e) => set({ name: e.target.value })} aria-label={t('name')} maxLength={200} />
              <Input value={d.expression} onChange={(e) => set({ expression: e.target.value })} aria-label={t('expression')}
                className="font-mono text-[13px]" maxLength={4000} />
              <Input value={d.description} onChange={(e) => set({ description: e.target.value })} aria-label={t('description')}
                placeholder={t('description')} maxLength={2000} />
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs">
                  <Checkbox
                    checked={m.approved}
                    onCheckedChange={async (c) => {
                      const { error } = await supabase.from('metrics').update({ approved: c === true }).eq('id', m.id);
                      done(error, t('saved'));
                    }}
                  />
                  {t('approved')}
                </label>
                {m.aiSuggested && <Badge variant="outline" title={t('aiSuggested')}><Sparkles className="size-3" aria-hidden /></Badge>}
                <Button size="sm" variant="outline" disabled={!valid(d)}
                  onClick={async () => done((await supabase.from('metrics').update(row(d)).eq('id', m.id)).error, t('saved'))}>
                  {t('save')}
                </Button>
                <Button size="icon" variant="ghost" className="size-8" aria-label={t('delete')}
                  onClick={async () => done((await supabase.from('metrics').delete().eq('id', m.id)).error, t('deleted'))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="grid gap-2 rounded-card border border-dashed border-border p-3 md:grid-cols-[12rem_1fr_1fr_auto] md:items-center">
        <Input value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} placeholder={t('name')} aria-label={t('name')} maxLength={200} />
        <Input value={fresh.expression} onChange={(e) => setFresh({ ...fresh, expression: e.target.value })} placeholder={t('expressionHint')}
          aria-label={t('expression')} className="font-mono text-[13px]" maxLength={4000} />
        <Input value={fresh.description} onChange={(e) => setFresh({ ...fresh, description: e.target.value })} placeholder={t('description')}
          aria-label={t('description')} maxLength={2000} />
        <Button type="submit" disabled={!valid(fresh)}><Plus className="size-4" aria-hidden />{t('add')}</Button>
      </form>
    </div>
  );
}
