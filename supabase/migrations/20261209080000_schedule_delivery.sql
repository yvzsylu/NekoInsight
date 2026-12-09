-- Schedule delivery for n8n (WF-01): due schedules and marking them sent.
-- Both are for trusted server callers only (the secret key maps to service_role).

create function public.due_schedules(p_limit integer default 50)
returns table (
  schedule_id uuid,
  report_id uuid,
  report_title text,
  project_id uuid,
  owner_id uuid,
  owner_email text,
  frequency public.schedule_frequency,
  next_run_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, r.id, r.title, r.project_id, p.id, p.email, s.frequency, s.next_run_at
  from public.report_schedules s
  join public.reports r on r.id = s.report_id
  join public.profiles p on p.id = s.owner_id
  where s.active
    and s.next_run_at <= now()
    and p.is_active
    -- The owner must still be analyst+ on the report's project (same rule as the RLS policies).
    and public.project_role_for(p.id, r.project_id) in ('analyst', 'project_admin')
  order by s.next_run_at
  limit least(greatest(p_limit, 1), 200);
$$;

-- Records a delivery and moves the schedule to its next slot after now().
create function public.mark_schedule_sent(p_schedule_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next timestamptz;
  v_schedule public.report_schedules;
begin
  select * into v_schedule from public.report_schedules where id = p_schedule_id for update;
  if not found then
    raise exception 'schedule not found' using errcode = 'P0002';
  end if;
  v_next := public.schedule_next_run(
    v_schedule.frequency, v_schedule.weekday, v_schedule.run_at_local, v_schedule.timezone, now());
  update public.report_schedules set last_sent_at = now(), next_run_at = v_next where id = p_schedule_id;
  perform public.log_event(
    'schedule.delivered', 'report_schedule', p_schedule_id::text, public.report_project_id(v_schedule.report_id),
    jsonb_build_object('reportId', v_schedule.report_id, 'ownerId', v_schedule.owner_id, 'nextRunAt', v_next));
  return v_next;
end;
$$;

revoke execute on function public.due_schedules(integer), public.mark_schedule_sent(uuid)
  from public, anon, authenticated;
grant execute on function public.due_schedules(integer), public.mark_schedule_sent(uuid) to service_role;
