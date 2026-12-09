-- Delivery bookkeeping (last_sent_at, next_run_at) is audited as `schedule.delivered`
-- by mark_schedule_sent; the generic trigger only records user-facing changes.
drop trigger audit_report_schedules on public.report_schedules;

create trigger audit_report_schedules_insert_delete
  after insert or delete on public.report_schedules
  for each row execute function public.audit_privileged_change();

create trigger audit_report_schedules_update
  after update on public.report_schedules
  for each row when (
    (old.frequency, old.weekday, old.run_at_local, old.timezone, old.active, old.owner_id, old.report_id)
    is distinct from
    (new.frequency, new.weekday, new.run_at_local, new.timezone, new.active, new.owner_id, new.report_id)
  )
  execute function public.audit_privileged_change();
