'use client';

import { CalendarClock, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { describeSchedule, ScheduleInput, scheduleRow, weekdayName } from '@/lib/report/schedule';
import { createClient } from '@/lib/supabase/client';

interface ScheduleRow {
  id: string;
  frequency: 'daily' | 'weekly';
  weekday: number | null;
  run_at_local: string;
  active: boolean;
  next_run_at: string | null;
  last_sent_at: string | null;
}

const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' });

/** Create and manage the user's own schedules for a report (RLS: owner only, analyst+). */
export function ScheduleDialog({ reportId, userId }: { reportId: string; userId: string }) {
  const t = useTranslations('schedule');
  const te = useTranslations('errors');
  const [schedules, setSchedules] = useState<ScheduleRow[] | null>(null);
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('weekly');
  const [weekday, setWeekday] = useState(1);
  const [time, setTime] = useState('08:00');
  const [busy, setBusy] = useState(false);
  const supabase = createClient();

  const load = async () => {
    const { data } = await supabase.from('report_schedules')
      .select('id, frequency, weekday, run_at_local, active, next_run_at, last_sent_at')
      .eq('report_id', reportId).order('created_at');
    setSchedules((data ?? []) as ScheduleRow[]);
  };
  const fail = () => toast.error(te('internal'));

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const input = ScheduleInput.safeParse(frequency === 'daily' ? { frequency, time } : { frequency, time, weekday });
    if (!input.success) return;
    setBusy(true);
    const { error } = await supabase.from('report_schedules').insert(scheduleRow(input.data, reportId, userId));
    setBusy(false);
    if (error) return error.code === '42501' ? toast.error(te('forbidden')) : fail();
    toast.success(t('created'));
    await load();
  };
  const setActive = async (id: string, active: boolean) => {
    const { error } = await supabase.from('report_schedules').update({ active }).eq('id', id);
    if (error) return fail();
    await load();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from('report_schedules').delete().eq('id', id);
    if (error) return fail();
    toast.success(t('removed'));
    await load();
  };

  return (
    <Dialog onOpenChange={(open) => open && void load()}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><CalendarClock className="size-4" aria-hidden />{t('open')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="schedule-frequency">{t('frequency')}</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as 'daily' | 'weekly')}>
              <SelectTrigger id="schedule-frequency" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">{t('daily')}</SelectItem>
                <SelectItem value="weekly">{t('weekly')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-time">{t('time')}</Label>
            <Input id="schedule-time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} required />
          </div>
          {frequency === 'weekly' && (
            <div className="col-span-2 space-y-2">
              <Label htmlFor="schedule-weekday">{t('weekday')}</Label>
              <Select value={String(weekday)} onValueChange={(v) => setWeekday(Number(v))}>
                <SelectTrigger id="schedule-weekday" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <SelectItem key={d} value={String(d)} className="capitalize">{weekdayName(d)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button type="submit" className="col-span-2" disabled={busy}>{t('create')}</Button>
        </form>
        <Separator />
        <section className="space-y-2">
          <h3 className="text-sm font-medium">{t('existing')}</h3>
          {schedules !== null && schedules.length === 0 && <p className="text-sm text-muted-foreground">{t('none')}</p>}
          <ul className="space-y-2">
            {schedules?.map((s) => (
              <li key={s.id} className="flex items-center gap-2 rounded-[10px] border border-border p-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {describeSchedule(s)}
                    {!s.active && <Badge variant="outline" className="ml-2">{t('paused')}</Badge>}
                  </p>
                  {s.active && s.next_run_at && (
                    <p className="text-xs text-muted-foreground">{t('next', { date: dateFormat.format(new Date(s.next_run_at)) })}</p>
                  )}
                  {s.last_sent_at && (
                    <p className="text-xs text-muted-foreground">{t('lastSent', { date: dateFormat.format(new Date(s.last_sent_at)) })}</p>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => void setActive(s.id, !s.active)}>
                  {s.active ? t('pause') : t('resume')}
                </Button>
                <Button variant="ghost" size="icon" className="size-8" aria-label={t('remove')} onClick={() => void remove(s.id)}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      </DialogContent>
    </Dialog>
  );
}
