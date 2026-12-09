-- Console support for the audit page: per-user activity counts and an audited CSV export.

-- Activity per user in a time window. SECURITY INVOKER: the caller's RLS on audit_log decides
-- which rows count (org admins see the org, project admins their projects, others themselves).
create function public.audit_activity(p_from timestamptz, p_to timestamptz, p_project_id uuid default null)
returns table (user_id uuid, created bigint, runs bigint, refined bigint, exported bigint, received bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with scoped as (
    select a.action, a.actor_id, a.details
    from public.audit_log a
    where a.at >= p_from and a.at < p_to
      and (p_project_id is null or a.project_id = p_project_id)
  ),
  per_actor as (
    select s.actor_id as user_id,
      count(*) filter (where s.action = 'report.create') as created,
      count(*) filter (where s.action = 'report.run') as runs,
      count(*) filter (where s.action in
        ('report.refine', 'report.refine_block', 'report.revert', 'report.answer_clarification')) as refined,
      count(*) filter (where s.action = 'report.export') as exported
    from scoped s
    where s.actor_id is not null
    group by s.actor_id
  ),
  per_recipient as (
    select (s.details ->> 'ownerId')::uuid as user_id, count(*) as received
    from scoped s
    where s.action = 'schedule.delivered' and s.details ? 'ownerId'
    group by 1
  )
  select coalesce(a.user_id, r.user_id),
         coalesce(a.created, 0), coalesce(a.runs, 0), coalesce(a.refined, 0), coalesce(a.exported, 0),
         coalesce(r.received, 0)
  from per_actor a
  full join per_recipient r on r.user_id = a.user_id
$$;

revoke execute on function public.audit_activity(timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.audit_activity(timestamptz, timestamptz, uuid) to authenticated;

-- Records that the caller exported audit rows. Only org admins, or project admins for their
-- project, may export (the same people who can read those rows).
create function public.record_audit_export(p_project_id uuid, p_filters jsonb, p_rows integer)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (
    public.is_org_admin()
    or (p_project_id is not null and public.has_project_role(p_project_id, 'project_admin'))
  ) then
    raise exception 'not allowed to export the audit log' using errcode = '42501';
  end if;
  return public.log_event(
    'audit.export', 'audit_log', null, p_project_id,
    jsonb_build_object('filters', coalesce(p_filters, '{}'::jsonb), 'rows', p_rows));
end;
$$;

revoke execute on function public.record_audit_export(uuid, jsonb, integer) from public, anon;
grant execute on function public.record_audit_export(uuid, jsonb, integer) to authenticated;
