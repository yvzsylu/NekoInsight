-- Append-only audit log, audit triggers on privileged changes, AI rate limits.

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  org_id uuid,
  project_id uuid,
  action text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  entity text,
  entity_id text,
  details jsonb not null default '{}'::jsonb
);
create index audit_log_org_at_idx on public.audit_log (org_id, at desc);
create index audit_log_project_at_idx on public.audit_log (project_id, at desc);
create index audit_log_actor_at_idx on public.audit_log (actor_id, at desc);
create index audit_log_action_idx on public.audit_log (action, at desc);

-- ---------------------------------------------------------------------------
-- Append-only: nobody may update or delete rows, not even the table owner
-- through a client. Enforced by a trigger and by revoked privileges.
-- ---------------------------------------------------------------------------
create function public.audit_log_block_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only (% blocked)', tg_op
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger audit_log_no_update
  before update or delete on public.audit_log
  for each row execute function public.audit_log_block_changes();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_block_changes();

-- ---------------------------------------------------------------------------
-- log_event: the only insert path for application code (Edge Functions with the
-- secret key). Clients cannot call it, so they cannot forge audit events that
-- would trigger security alerts. org_id is derived from the project or actor.
-- ---------------------------------------------------------------------------
create function public.log_event(
  p_action text,
  p_entity text default null,
  p_entity_id text default null,
  p_project_id uuid default null,
  p_details jsonb default '{}'::jsonb,
  p_actor_id uuid default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := coalesce(p_actor_id, auth.uid());
  v_org uuid;
  v_id bigint;
begin
  if p_project_id is not null then
    select pr.org_id into v_org from public.projects pr where pr.id = p_project_id;
  end if;
  if v_org is null and v_actor is not null then
    select pf.org_id into v_org from public.profiles pf where pf.id = v_actor;
  end if;

  insert into public.audit_log (actor_id, org_id, project_id, action, entity, entity_id, details)
  values (v_actor, v_org, p_project_id, p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.log_event(text, text, text, uuid, jsonb, uuid) from public, anon;
revoke execute on function public.log_event(text, text, text, uuid, jsonb, uuid) from authenticated;
grant execute on function public.log_event(text, text, text, uuid, jsonb, uuid) to service_role;
revoke execute on function public.audit_log_block_changes() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Audit triggers on privileged changes.
-- ---------------------------------------------------------------------------
create function public.audit_privileged_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_action text;
  v_entity_id text;
  v_details jsonb;
  v_subject_user uuid;
begin
  case tg_table_name
    when 'profiles' then
      v_action := 'member.org_role_change';
      v_entity_id := new.id::text;
      v_subject_user := new.id;
      v_details := jsonb_build_object('user_id', new.id, 'from', old.org_role, 'to', new.org_role);
    when 'project_members' then
      v_action := 'member.project_role_' || lower(tg_op);
      v_project := coalesce(new.project_id, old.project_id);
      v_entity_id := coalesce(new.user_id, old.user_id)::text;
      v_details := jsonb_build_object(
        'user_id', coalesce(new.user_id, old.user_id),
        'from', case when tg_op <> 'INSERT' then old.role end,
        'to', case when tg_op <> 'DELETE' then new.role end
      );
    when 'data_sources' then
      v_action := 'data_source.' || lower(tg_op);
      v_project := coalesce(new.project_id, old.project_id);
      v_entity_id := coalesce(new.id, old.id)::text;
      v_details := jsonb_build_object(
        'kind', coalesce(new.kind, old.kind),
        'name', coalesce(new.name, old.name),
        'status', case when tg_op <> 'DELETE' then new.status end
      );
    when 'dataset_columns' then
      v_action := 'dictionary.sensitive_change';
      v_project := public.dataset_table_project_id(new.table_id);
      v_entity_id := new.id::text;
      v_details := jsonb_build_object('column', new.column_name, 'from', old.is_sensitive, 'to', new.is_sensitive);
    when 'report_schedules' then
      v_action := 'schedule.' || lower(tg_op);
      v_project := public.report_project_id(coalesce(new.report_id, old.report_id));
      v_entity_id := coalesce(new.id, old.id)::text;
      v_details := jsonb_build_object(
        'report_id', coalesce(new.report_id, old.report_id),
        'owner_id', coalesce(new.owner_id, old.owner_id),
        'frequency', case when tg_op <> 'DELETE' then new.frequency end,
        'active', case when tg_op <> 'DELETE' then new.active end
      );
  end case;

  insert into public.audit_log (actor_id, org_id, project_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    coalesce(
      (select pr.org_id from public.projects pr where pr.id = v_project),
      (select pf.org_id from public.profiles pf where pf.id = coalesce(auth.uid(), v_subject_user))
    ),
    v_project,
    v_action,
    tg_table_name,
    v_entity_id,
    v_details
  );
  return coalesce(new, old);
end;
$$;

revoke execute on function public.audit_privileged_change() from public, anon, authenticated;

create trigger audit_profiles_org_role
  after update of org_role on public.profiles
  for each row when (old.org_role is distinct from new.org_role)
  execute function public.audit_privileged_change();

create trigger audit_project_members
  after insert or update or delete on public.project_members
  for each row execute function public.audit_privileged_change();

-- Status changes during ingestion are audited by the functions themselves; here
-- only creation, deletion and renames.
create trigger audit_data_sources_insert_delete
  after insert or delete on public.data_sources
  for each row execute function public.audit_privileged_change();

create trigger audit_data_sources_rename
  after update of name on public.data_sources
  for each row when (old.name is distinct from new.name)
  execute function public.audit_privileged_change();

create trigger audit_dataset_columns_sensitive
  after update of is_sensitive on public.dataset_columns
  for each row when (old.is_sensitive is distinct from new.is_sensitive)
  execute function public.audit_privileged_change();

create trigger audit_report_schedules
  after insert or update or delete on public.report_schedules
  for each row execute function public.audit_privileged_change();

-- ---------------------------------------------------------------------------
-- AI rate limiting: one row per user and minute window.
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  window_start timestamptz not null,
  project_id uuid references public.projects (id) on delete cascade,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, window_start)
);
create index ai_usage_project_window_idx on public.ai_usage (project_id, window_start);

-- Records one AI request for p_user_id and returns true if it is within the
-- per-minute limit (and the optional per-project daily cap). Called by Edge
-- Functions with the secret key before every AI call.
create function public.check_rate_limit(
  p_user_id uuid,
  p_per_minute integer,
  p_project_id uuid default null,
  p_project_daily_cap integer default null
)
returns boolean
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
      return false;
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
    return false;
  end if;
  return true;
end;
$$;

revoke execute on function public.check_rate_limit(uuid, integer, uuid, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(uuid, integer, uuid, integer) to service_role;

-- ---------------------------------------------------------------------------
-- Grants and RLS
-- ---------------------------------------------------------------------------
revoke all on public.audit_log, public.ai_usage from anon, authenticated;
revoke update, delete, truncate on public.audit_log from service_role;
grant select, insert on public.audit_log to service_role;
grant select on public.audit_log to authenticated;
grant select, insert, update on public.ai_usage to service_role;
grant select on public.ai_usage to authenticated;

alter table public.audit_log enable row level security;
alter table public.ai_usage enable row level security;

-- Org admins: everything in their org. Project admins: their projects' rows.
-- Everyone: their own actions.
create policy audit_log_select on public.audit_log
  for select to authenticated
  using (
    actor_id = (select auth.uid())
    or (org_id = (select public.current_org_id()) and (select public.is_org_admin()))
    or (project_id is not null and public.has_project_role(project_id, 'project_admin'))
  );

create policy ai_usage_select on public.ai_usage
  for select to authenticated
  using (user_id = (select auth.uid()));
