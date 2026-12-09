-- Say which AI limit was hit, so clients can tell "wait a minute" from "the project's daily quota is used up".
drop function public.check_rate_limit(uuid, integer, uuid, integer);

-- Counts one AI request. Returns 'ok', 'per_minute' (user over the per-minute limit, not counted)
-- or 'daily_cap' (project over its daily cap, not counted).
create function public.consume_ai_request(
  p_user_id uuid,
  p_per_minute integer,
  p_project_id uuid default null,
  p_project_daily_cap integer default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := date_trunc('minute', now());
  v_count integer;
  v_project_today integer;
begin
  if p_project_id is not null and p_project_daily_cap is not null then
    select coalesce(sum(u.count), 0) into v_project_today
    from public.ai_usage u
    where u.project_id = p_project_id
      and u.window_start >= date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul';
    if v_project_today >= p_project_daily_cap then
      return 'daily_cap';
    end if;
  end if;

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
  return 'ok';
end;
$$;

revoke execute on function public.consume_ai_request(uuid, integer, uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_request(uuid, integer, uuid, integer) to service_role;
