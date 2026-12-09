-- Safety net for report runs whose worker died (e.g. the Edge Runtime wall-clock limit): every
-- minute, runs still queued/running after 4 minutes are marked failed, their unfinished steps too.
-- Realtime pushes the change, so a waiting console or mobile screen shows the error instead of
-- spinning forever. The functions' own time budget normally finishes runs long before this.
create extension if not exists pg_cron with schema pg_catalog;

create function private.expire_stale_runs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    update public.report_runs r set
      status = 'failed',
      finished_at = now(),
      error = 'Report generation timed out',
      steps = coalesce((
        select jsonb_agg(
          case when s ->> 'status' in ('running', 'pending') then jsonb_set(s, '{status}', '"failed"') else s end
          order by o)
        from jsonb_array_elements(r.steps) with ordinality as e(s, o)
      ), r.steps)
    where r.status in ('queued', 'running')
      and r.created_at < now() - interval '4 minutes'
    returning r.id, r.report_id, r.triggered_by_user
  )
  insert into public.audit_log (actor_id, org_id, project_id, action, entity, entity_id, details)
  select e.triggered_by_user, p.org_id, p.id, 'report.failed', 'report', e.report_id::text,
         jsonb_build_object('runId', e.id, 'reason', 'timeout')
  from expired e
  join public.reports rep on rep.id = e.report_id
  join public.projects p on p.id = rep.project_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function private.expire_stale_runs() from public, anon, authenticated;

select cron.schedule('expire-stale-report-runs', '* * * * *', 'select private.expire_stale_runs()');
