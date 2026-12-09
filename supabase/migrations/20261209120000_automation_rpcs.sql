-- Read models for the n8n workflows (secret key only): WF-02 weekly admin digest, WF-03 security alerts.

-- Active org owners and admins, the recipients of both emails.
create function private.org_admin_emails(p_org_id uuid)
returns text[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(p.email order by p.email), '{}')
  from public.profiles p
  where p.org_id = p_org_id and p.is_active and p.org_role in ('owner', 'admin');
$$;

-- One row per organization with activity counts for the last p_days days.
create function public.weekly_digest(p_days integer default 7)
returns table (
  org_id uuid,
  org_name text,
  admin_emails text[],
  period_from timestamptz,
  period_to timestamptz,
  summary jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with period as (
    select now() - make_interval(days => least(greatest(p_days, 1), 31)) as from_at, now() as to_at
  ),
  runs as (
    select pr.org_id, r.id as report_id, r.title, pr.name as project_name, rr.status, rr.llm_tokens
    from public.report_runs rr
    join public.reports r on r.id = rr.report_id
    join public.projects pr on pr.id = r.project_id
    cross join period
    where rr.created_at >= period.from_at and rr.created_at <= period.to_at
  ),
  events as (
    select a.org_id, a.action, a.actor_id
    from public.audit_log a
    cross join period
    where a.at >= period.from_at and a.at <= period.to_at
  )
  select
    o.id,
    o.name,
    private.org_admin_emails(o.id),
    period.from_at,
    period.to_at,
    jsonb_build_object(
      'runs', (select count(*) from runs where runs.org_id = o.id),
      'failedRuns', (select count(*) from runs where runs.org_id = o.id and runs.status = 'failed'),
      'llmTokens', (select coalesce(sum(runs.llm_tokens), 0) from runs where runs.org_id = o.id),
      'reportsCreated', (select count(*) from events e where e.org_id = o.id and e.action = 'report.create'),
      'exports', (select count(*) from events e where e.org_id = o.id and e.action = 'report.export'),
      'largeExports', (select count(*) from events e where e.org_id = o.id and e.action = 'export.large'),
      'permissionDenied', (select count(*) from events e where e.org_id = o.id and e.action = 'permission.denied'),
      'activeUsers', (
        select count(distinct e.actor_id) from events e
        join public.profiles p on p.id = e.actor_id
        where e.org_id = o.id and p.org_id = o.id
      ),
      'topReports', coalesce((
        select jsonb_agg(t order by t.runs desc, t.title)
        from (
          select runs.title, runs.project_name as project, count(*) as runs
          from runs where runs.org_id = o.id
          group by runs.report_id, runs.title, runs.project_name
          order by count(*) desc, runs.title
          limit 5
        ) t
      ), '[]'::jsonb)
    )
  from public.organizations o
  cross join period;
$$;

-- What an alert email needs about one audit row; no row when the event is not an alert.
create function public.security_alert_details(p_audit_id bigint)
returns table (
  audit_id bigint,
  kind text,
  action text,
  at timestamptz,
  org_name text,
  project_name text,
  actor_email text,
  subject_email text,
  details jsonb,
  admin_emails text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.id,
    private.security_alert_kind(a),
    a.action,
    a.at,
    o.name,
    pr.name,
    actor.email,
    subject.email,
    a.details,
    private.org_admin_emails(o.id)
  from public.audit_log a
  left join public.projects pr on pr.id = a.project_id
  left join public.organizations o on o.id = coalesce(a.org_id, pr.org_id)
  left join public.profiles actor on actor.id = a.actor_id
  left join public.profiles subject on subject.id = case
    when a.details ->> 'user_id' ~* '^[0-9a-f-]{36}$' then (a.details ->> 'user_id')::uuid
  end
  where a.id = p_audit_id
    and private.security_alert_kind(a) is not null;
$$;

revoke execute on function private.org_admin_emails(uuid) from public, anon, authenticated;
revoke execute on function public.weekly_digest(integer), public.security_alert_details(bigint)
  from public, anon, authenticated;
grant execute on function public.weekly_digest(integer), public.security_alert_details(bigint) to service_role;
