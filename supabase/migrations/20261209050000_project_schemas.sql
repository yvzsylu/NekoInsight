-- Per-project data schemas `ds_<short_id>` and NOLOGIN reader roles.
-- The Data API never exposes these schemas; only Edge Functions reach them,
-- connected as `postgres` and switching to the project's reader role inside a
-- read-only transaction (see _shared/executor.ts).

create function public.project_schema_name(p_short_id text)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'ds_' || p_short_id
$$;

create function public.project_reader_role(p_short_id text)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'ds_' || p_short_id || '_reader'
$$;

-- Creates the schema and reader role for a project (idempotent).
create function public.provision_project_schema(p_project_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_short_id text;
  v_schema text;
  v_role text;
begin
  select pr.short_id into strict v_short_id from public.projects pr where pr.id = p_project_id;
  if v_short_id !~ '^[0-9a-f]{12}$' then
    raise exception 'unexpected short_id %', v_short_id;
  end if;
  v_schema := public.project_schema_name(v_short_id);
  v_role := public.project_reader_role(v_short_id);

  execute format('create schema if not exists %I', v_schema);

  if not exists (select 1 from pg_catalog.pg_roles r where r.rolname = v_role) then
    execute format('create role %I nologin noinherit', v_role);
  end if;

  -- Connections used by Edge Functions (`postgres`) may switch to the reader
  -- role, without inheriting its (smaller) privileges.
  execute format('grant %I to postgres with set true, inherit false', v_role);

  execute format('revoke all on schema %I from public, anon, authenticated, service_role', v_schema);
  execute format('grant usage on schema %I to %I', v_schema, v_role);
  execute format('grant select on all tables in schema %I to %I', v_schema, v_role);
  execute format(
    'alter default privileges for role postgres in schema %I grant select on tables to %I',
    v_schema, v_role
  );
  execute format(
    'alter default privileges for role postgres in schema %I revoke all on tables from public, anon, authenticated, service_role',
    v_schema
  );
  return v_schema;
end;
$$;

-- Drops the schema (with its data) and the reader role of a deleted project.
create function public.deprovision_project_schema(p_short_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schema text := public.project_schema_name(p_short_id);
  v_role text := public.project_reader_role(p_short_id);
begin
  if p_short_id !~ '^[0-9a-f]{12}$' then
    raise exception 'unexpected short_id %', p_short_id;
  end if;
  execute format('drop schema if exists %I cascade', v_schema);
  if exists (select 1 from pg_catalog.pg_roles r where r.rolname = v_role) then
    execute format('alter default privileges for role postgres revoke all on tables from %I', v_role);
    execute format('drop role %I', v_role);
  end if;
end;
$$;

create function public.projects_provision_schema()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.provision_project_schema(new.id);
    return new;
  end if;
  perform public.deprovision_project_schema(old.short_id);
  return old;
end;
$$;

create trigger projects_schema_after_insert
  after insert on public.projects
  for each row execute function public.projects_provision_schema();

create trigger projects_schema_after_delete
  after delete on public.projects
  for each row execute function public.projects_provision_schema();

revoke execute on function
  public.provision_project_schema(uuid),
  public.deprovision_project_schema(text),
  public.projects_provision_schema()
from public, anon, authenticated;
grant execute on function public.provision_project_schema(uuid) to service_role;

revoke execute on function public.project_schema_name(text), public.project_reader_role(text) from public, anon;
grant execute on function public.project_schema_name(text), public.project_reader_role(text) to authenticated, service_role;
