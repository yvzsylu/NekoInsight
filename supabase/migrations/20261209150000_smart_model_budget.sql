-- Replace the per-project daily cap with one daily budget for the smart model, shared by all
-- projects: the first N questions of the day (Europe/Istanbul) use the smart model, later ones the
-- fast model. Nothing is blocked by the budget; only the per-user per-minute limit still rejects.
drop function public.consume_ai_request(uuid, integer, uuid, integer);

create table public.ai_smart_budget (
  day date primary key,
  used integer not null default 0 check (used >= 0)
);
comment on table public.ai_smart_budget is 'Smart-model questions used per day (Europe/Istanbul), across all projects.';

revoke all on public.ai_smart_budget from anon, authenticated;
grant select, insert, update on public.ai_smart_budget to service_role;
grant select on public.ai_smart_budget to authenticated;
alter table public.ai_smart_budget enable row level security;
create policy ai_smart_budget_select on public.ai_smart_budget
  for select to authenticated
  using ((select public.is_org_admin()));

-- Counts one AI request. Returns 'per_minute' (user over the per-minute limit; not counted),
-- otherwise the model tier to use: 'smart' while today's smart budget lasts, then 'fast'.
-- A null budget means no smart budget (always 'smart').
create function public.consume_ai_request(
  p_user_id uuid,
  p_per_minute integer,
  p_project_id uuid default null,
  p_smart_daily_budget integer default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_day date := (now() at time zone 'Europe/Istanbul')::date;
  v_count integer;
  v_used integer;
begin
  insert into public.ai_usage as u (user_id, window_start, project_id, count)
  values (p_user_id, v_window, p_project_id, 1)
  on conflict (user_id, window_start) do update set count = u.count + 1
  returning u.count into v_count;

  if v_count > p_per_minute then
    -- Do not count rejected requests against the window.
    update public.ai_usage u set count = u.count - 1
    where u.user_id = p_user_id and u.window_start = v_window;
    return 'per_minute';
  end if;

  if p_smart_daily_budget is null then
    return 'smart';
  end if;
  if p_smart_daily_budget <= 0 then
    return 'fast';
  end if;

  insert into public.ai_smart_budget as b (day, used)
  values (v_day, 1)
  on conflict (day) do update set used = b.used + 1
    where b.used < p_smart_daily_budget
  returning b.used into v_used;
  return case when v_used is null then 'fast' else 'smart' end;
end;
$$;

revoke execute on function public.consume_ai_request(uuid, integer, uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_request(uuid, integer, uuid, integer) to service_role;
