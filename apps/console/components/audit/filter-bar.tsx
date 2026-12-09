'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ACTION_CATALOG } from '@/lib/audit/catalog';
import { type AuditFilters, filterHref } from '@/lib/audit/filters';

const ALL = '__all__';

export function AuditFilterBar(
  { filters, users, projects, scopedProject }: {
    filters: AuditFilters;
    users: Array<{ id: string; name: string }>;
    projects: Array<{ id: string; name: string }>;
    /** Project admins only see their project; the project filter is fixed. */
    scopedProject: { id: string; name: string } | null;
  },
) {
  const t = useTranslations('audit');
  const router = useRouter();
  const [state, setState] = useState({
    user: filters.user ?? ALL,
    project: filters.project ?? ALL,
    action: filters.action ?? ALL,
    from: filters.from ?? '',
    to: filters.to ?? '',
  });
  const value = (v: string) => (v === ALL || v === '' ? undefined : v);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    router.push(filterHref('/audit', {
      view: filters.view,
      user: value(state.user),
      project: value(state.project),
      action: value(state.action),
      from: value(state.from),
      to: value(state.to),
      page: 1,
    }));
  };

  return (
    <form onSubmit={apply} className="grid gap-3 rounded-card border border-border p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto_auto_auto] lg:items-end">
      <div className="space-y-1.5">
        <Label htmlFor="f-user">{t('filters.user')}</Label>
        <Select value={state.user} onValueChange={(v) => setState({ ...state, user: v })}>
          <SelectTrigger id="f-user" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
            {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="f-project">{t('filters.project')}</Label>
        {scopedProject
          ? <p className="flex h-9 items-center text-sm text-muted-foreground">{t('filters.projectScoped', { project: scopedProject.name })}</p>
          : (
            <Select value={state.project} onValueChange={(v) => setState({ ...state, project: v })}>
              <SelectTrigger id="f-project" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="f-action">{t('filters.action')}</Label>
        <Select value={state.action} onValueChange={(v) => setState({ ...state, action: v })}>
          <SelectTrigger id="f-action" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t('filters.all')}</SelectItem>
            {Object.entries(ACTION_CATALOG).map(([family, actions]) => (
              <SelectGroup key={family}>
                <SelectLabel>{family}</SelectLabel>
                {actions.map((a) => <SelectItem key={`${family}.${a}`} value={`${family}.${a}`}>{t(`actions.${family}.${a}`)}</SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="f-from">{t('filters.from')}</Label>
        <Input id="f-from" type="date" value={state.from} onChange={(e) => setState({ ...state, from: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="f-to">{t('filters.to')}</Label>
        <Input id="f-to" type="date" value={state.to} onChange={(e) => setState({ ...state, to: e.target.value })} />
      </div>
      <div className="flex gap-2">
        <Button type="submit">{t('filters.apply')}</Button>
        <Button type="button" variant="ghost" onClick={() => router.push(filterHref('/audit', { view: filters.view }))}>{t('filters.reset')}</Button>
      </div>
    </form>
  );
}
