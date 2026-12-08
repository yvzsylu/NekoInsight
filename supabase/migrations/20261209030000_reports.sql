-- Reports, versions, runs, schedules and feedback.
-- Visibility: saved reports are readable by every project member; drafts only by
-- their owner and project admins. Creating/refining needs analyst or higher.
-- Runs and versions are written by Edge Functions after their own role checks.

create type public.run_trigger as enum ('user', 'schedule');
create type public.run_status as enum ('queued', 'running', 'needs_clarification', 'succeeded', 'failed');
create type public.schedule_frequency as enum ('daily', 'weekly');

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(title) between 1 and 300),
  current_version integer not null default 1 check (current_version >= 1),
  is_saved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_project_id_idx on public.reports (project_id, updated_at desc);
create index reports_owner_id_idx on public.reports (owner_id);

create table public.report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  version integer not null check (version >= 1),
  instruction text not null check (length(instruction) <= 4000),
  spec jsonb not null,
  change_summary text check (change_summary is null or length(change_summary) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (report_id, version)
);

create table public.report_runs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  version integer not null,
  triggered_by public.run_trigger not null,
  triggered_by_user uuid references public.profiles (id) on delete set null,
  status public.run_status not null default 'queued',
  -- Live progress for the step timeline: [{ "key", "label", "status", "at", "detail" }]
  steps jsonb not null default '[]'::jsonb,
  -- Block results, capped in size by the executor.
  result jsonb,
  rows_read bigint,
  duration_ms integer,
  llm_tokens integer,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (report_id, version) references public.report_versions (report_id, version) on delete cascade
);
create index report_runs_report_id_idx on public.report_runs (report_id, created_at desc);
create index report_runs_triggered_by_user_idx on public.report_runs (triggered_by_user, created_at desc);

create table public.report_schedules (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  frequency public.schedule_frequency not null,
  -- 1 = Monday … 7 = Sunday (ISO); required for weekly schedules.
  weekday smallint check (weekday between 1 and 7),
  run_at_local time not null,
  timezone text not null default 'Europe/Istanbul',
  next_run_at timestamptz,
  last_sent_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((frequency = 'weekly') = (weekday is not null))
);
create index report_schedules_due_idx on public.report_schedules (next_run_at) where active;

create table public.report_feedback (
  run_id uuid not null references public.report_runs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating in (-1, 1)),
  comment text check (comment is null or length(comment) <= 2000),
  created_at timestamptz not null default now(),
  primary key (run_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function public.report_project_id(p_report_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.project_id from public.reports r where r.id = p_report_id
$$;

-- Saved reports: any project member. Drafts: the owner (analyst+) and project admins.
create function public.can_read_report(p_report_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select
      (r.is_saved and public.has_project_role(r.project_id, 'viewer'))
      or (r.owner_id = auth.uid() and public.has_project_role(r.project_id, 'analyst'))
      or public.has_project_role(r.project_id, 'project_admin')
    from public.reports r
    where r.id = p_report_id
  ), false)
$$;

create function public.run_report_id(p_run_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select rr.report_id from public.report_runs rr where rr.id = p_run_id
$$;

-- Next delivery time after `p_after` for a schedule definition, in UTC.
create function public.schedule_next_run(
  p_frequency public.schedule_frequency,
  p_weekday smallint,
  p_run_at_local time,
  p_timezone text,
  p_after timestamptz
)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  local_after timestamp := p_after at time zone p_timezone;
  candidate timestamp := date_trunc('day', local_after) + p_run_at_local;
begin
  if p_frequency = 'daily' then
    if candidate <= local_after then
      candidate := candidate + interval '1 day';
    end if;
  else
    candidate := candidate + make_interval(days => ((p_weekday - extract(isodow from candidate)::int + 7) % 7));
    if candidate <= local_after then
      candidate := candidate + interval '7 days';
    end if;
  end if;
  return candidate at time zone p_timezone;
end;
$$;

create function public.report_schedules_set_next_run()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT'
    or new.frequency is distinct from old.frequency
    or new.weekday is distinct from old.weekday
    or new.run_at_local is distinct from old.run_at_local
    or new.timezone is distinct from old.timezone
    or (new.active and not old.active) then
    new.next_run_at := public.schedule_next_run(new.frequency, new.weekday, new.run_at_local, new.timezone, now());
  end if;
  return new;
end;
$$;

create trigger report_schedules_next_run
  before insert or update on public.report_schedules
  for each row execute function public.report_schedules_set_next_run();

create function public.reports_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger reports_updated_at
  before update on public.reports
  for each row execute function public.reports_touch_updated_at();

revoke execute on function
  public.report_project_id(uuid),
  public.can_read_report(uuid),
  public.run_report_id(uuid),
  public.schedule_next_run(public.schedule_frequency, smallint, time, text, timestamptz),
  public.report_schedules_set_next_run(),
  public.reports_touch_updated_at()
from public, anon;
grant execute on function
  public.report_project_id(uuid),
  public.can_read_report(uuid),
  public.run_report_id(uuid),
  public.schedule_next_run(public.schedule_frequency, smallint, time, text, timestamptz)
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.reports, public.report_versions, public.report_runs,
  public.report_schedules, public.report_feedback from anon, authenticated;

grant select, insert, update (title, is_saved), delete on public.reports to authenticated;
grant select, insert on public.report_versions to authenticated;
grant select on public.report_runs to authenticated;
grant select, insert, update (frequency, weekday, run_at_local, timezone, active), delete
  on public.report_schedules to authenticated;
grant select, insert, update (rating, comment), delete on public.report_feedback to authenticated;

grant all on public.reports, public.report_versions, public.report_runs,
  public.report_schedules, public.report_feedback to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.reports enable row level security;
alter table public.report_versions enable row level security;
alter table public.report_runs enable row level security;
alter table public.report_schedules enable row level security;
alter table public.report_feedback enable row level security;

-- reports
create policy reports_select on public.reports
  for select to authenticated
  using (public.can_read_report(id));

create policy reports_insert on public.reports
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.has_project_role(project_id, 'analyst'));

-- Owners (analyst+) rename and save their reports; project admins can too.
create policy reports_update on public.reports
  for update to authenticated
  using (
    (owner_id = (select auth.uid()) and public.has_project_role(project_id, 'analyst'))
    or public.has_project_role(project_id, 'project_admin')
  );

create policy reports_delete on public.reports
  for delete to authenticated
  using (
    (owner_id = (select auth.uid()) and public.has_project_role(project_id, 'analyst'))
    or public.has_project_role(project_id, 'project_admin')
  );

-- report_versions: readable with the report; new versions need analyst+ on a report the user can read.
create policy report_versions_select on public.report_versions
  for select to authenticated
  using (public.can_read_report(report_id));

create policy report_versions_insert on public.report_versions
  for insert to authenticated
  with check (
    public.can_read_report(report_id)
    and public.has_project_role(public.report_project_id(report_id), 'analyst')
    and created_by = (select auth.uid())
  );

-- report_runs: readable with the report (also drives Realtime). Written by functions only.
create policy report_runs_select on public.report_runs
  for select to authenticated
  using (public.can_read_report(report_id));

-- report_schedules: owner only, and the owner must still be analyst+ on the project.
create policy report_schedules_select on public.report_schedules
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy report_schedules_insert on public.report_schedules
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and public.can_read_report(report_id)
    and public.has_project_role(public.report_project_id(report_id), 'analyst')
  );

create policy report_schedules_update on public.report_schedules
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (public.has_project_role(public.report_project_id(report_id), 'analyst'));

create policy report_schedules_delete on public.report_schedules
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- report_feedback: users rate runs they can read; project admins read all ratings.
create policy report_feedback_select on public.report_feedback
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.has_project_role(public.report_project_id(public.run_report_id(run_id)), 'project_admin')
  );

create policy report_feedback_insert on public.report_feedback
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.can_read_report(public.run_report_id(run_id)));

create policy report_feedback_update on public.report_feedback
  for update to authenticated
  using (user_id = (select auth.uid()));

create policy report_feedback_delete on public.report_feedback
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Live step timeline for clients.
alter publication supabase_realtime add table public.report_runs;
