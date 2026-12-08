-- Data sources, data dictionary, business glossary and verified queries.
-- Read: any project member. Write: project admins (structure is created by Edge
-- Functions with the secret key; admins edit descriptions, flags and approval).

create type public.data_source_kind as enum ('upload', 'postgres');
create type public.data_source_status as enum ('pending', 'ingesting', 'profiling', 'ready', 'error');
create type public.semantic_type as enum ('id', 'date', 'category', 'measure', 'money', 'text');

create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind public.data_source_kind not null,
  name text not null check (length(trim(name)) between 1 and 200),
  -- Schema holding the data: `ds_<short_id>` for uploads, the external schema for postgres.
  schema_name text not null,
  -- Name of the Vault secret with the external connection URL (postgres only).
  vault_secret_name text,
  status public.data_source_status not null default 'pending',
  status_detail text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, name),
  check ((kind = 'postgres') = (vault_secret_name is not null))
);
create index data_sources_project_id_idx on public.data_sources (project_id);

create table public.dataset_tables (
  id uuid primary key default gen_random_uuid(),
  data_source_id uuid not null references public.data_sources (id) on delete cascade,
  table_name text not null,
  row_count bigint,
  enabled boolean not null default true,
  description text,
  ai_description text,
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (data_source_id, table_name)
);

create table public.dataset_columns (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.dataset_tables (id) on delete cascade,
  column_name text not null,
  ordinal smallint not null default 0,
  data_type text not null,
  semantic_type public.semantic_type,
  description text,
  ai_description text,
  sample_values jsonb,
  null_ratio real,
  distinct_count bigint,
  is_sensitive boolean not null default false,
  ai_suggested_sensitive boolean not null default false,
  unique (table_id, column_name)
);

create table public.metrics (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 200),
  expression text not null check (length(expression) <= 4000),
  description text,
  ai_suggested boolean not null default false,
  approved boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, name)
);

create table public.verified_queries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  question text not null check (length(question) <= 2000),
  sql text not null check (length(sql) <= 20000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index verified_queries_project_id_idx on public.verified_queries (project_id);

-- Starter questions suggested by profiling, shown on the Ask screen.
create table public.starter_questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  question text not null check (length(question) <= 500),
  created_at timestamptz not null default now()
);
create index starter_questions_project_id_idx on public.starter_questions (project_id);

-- ---------------------------------------------------------------------------
-- Project lookups for nested rows (security definer: used inside policies).
-- ---------------------------------------------------------------------------
create function public.data_source_project_id(p_data_source_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ds.project_id from public.data_sources ds where ds.id = p_data_source_id
$$;

create function public.dataset_table_project_id(p_table_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ds.project_id
  from public.dataset_tables t
  join public.data_sources ds on ds.id = t.data_source_id
  where t.id = p_table_id
$$;

-- Project id from a Storage object path `<project_id>/...`; null if malformed.
create function public.storage_path_project_id(p_name text)
returns uuid
language sql
immutable
security definer
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(p_name, '/', 1)::uuid
  end
$$;

revoke execute on function
  public.data_source_project_id(uuid),
  public.dataset_table_project_id(uuid),
  public.storage_path_project_id(text)
from public, anon;
grant execute on function
  public.data_source_project_id(uuid),
  public.dataset_table_project_id(uuid),
  public.storage_path_project_id(text)
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on public.data_sources, public.dataset_tables, public.dataset_columns,
  public.metrics, public.verified_queries, public.starter_questions from anon, authenticated;

grant select, update (name) on public.data_sources to authenticated;
grant select, update (enabled, description, approved) on public.dataset_tables to authenticated;
grant select, update (semantic_type, description, is_sensitive) on public.dataset_columns to authenticated;
grant select, insert, update (name, expression, description, approved), delete on public.metrics to authenticated;
grant select, insert, update (question, sql), delete on public.verified_queries to authenticated;
grant select, insert, delete on public.starter_questions to authenticated;

grant all on public.data_sources, public.dataset_tables, public.dataset_columns,
  public.metrics, public.verified_queries, public.starter_questions to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.data_sources enable row level security;
alter table public.dataset_tables enable row level security;
alter table public.dataset_columns enable row level security;
alter table public.metrics enable row level security;
alter table public.verified_queries enable row level security;
alter table public.starter_questions enable row level security;

-- data_sources
create policy data_sources_select on public.data_sources
  for select to authenticated
  using (public.has_project_role(project_id, 'viewer'));
create policy data_sources_update on public.data_sources
  for update to authenticated
  using (public.has_project_role(project_id, 'project_admin'));

-- dataset_tables
create policy dataset_tables_select on public.dataset_tables
  for select to authenticated
  using (public.has_project_role(public.data_source_project_id(data_source_id), 'viewer'));
create policy dataset_tables_update on public.dataset_tables
  for update to authenticated
  using (public.has_project_role(public.data_source_project_id(data_source_id), 'project_admin'));

-- dataset_columns: sensitive columns (and their sample values) are visible to
-- project admins only.
create policy dataset_columns_select on public.dataset_columns
  for select to authenticated
  using (
    public.has_project_role(public.dataset_table_project_id(table_id), 'viewer')
    and (not is_sensitive or public.has_project_role(public.dataset_table_project_id(table_id), 'project_admin'))
  );
create policy dataset_columns_update on public.dataset_columns
  for update to authenticated
  using (public.has_project_role(public.dataset_table_project_id(table_id), 'project_admin'));

-- metrics, verified_queries, starter_questions
create policy metrics_select on public.metrics
  for select to authenticated using (public.has_project_role(project_id, 'viewer'));
create policy metrics_insert on public.metrics
  for insert to authenticated with check (public.has_project_role(project_id, 'project_admin'));
create policy metrics_update on public.metrics
  for update to authenticated using (public.has_project_role(project_id, 'project_admin'));
create policy metrics_delete on public.metrics
  for delete to authenticated using (public.has_project_role(project_id, 'project_admin'));

create policy verified_queries_select on public.verified_queries
  for select to authenticated using (public.has_project_role(project_id, 'viewer'));
create policy verified_queries_insert on public.verified_queries
  for insert to authenticated
  with check (public.has_project_role(project_id, 'project_admin') and created_by = (select auth.uid()));
create policy verified_queries_update on public.verified_queries
  for update to authenticated using (public.has_project_role(project_id, 'project_admin'));
create policy verified_queries_delete on public.verified_queries
  for delete to authenticated using (public.has_project_role(project_id, 'project_admin'));

create policy starter_questions_select on public.starter_questions
  for select to authenticated using (public.has_project_role(project_id, 'viewer'));
create policy starter_questions_insert on public.starter_questions
  for insert to authenticated with check (public.has_project_role(project_id, 'project_admin'));
create policy starter_questions_delete on public.starter_questions
  for delete to authenticated using (public.has_project_role(project_id, 'project_admin'));

-- ---------------------------------------------------------------------------
-- Storage: private `uploads` bucket, objects under `<project_id>/...`,
-- upload and read for project admins only.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 52428800, array['text/csv', 'text/plain', 'application/vnd.ms-excel']);

create policy uploads_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and public.has_project_role(public.storage_path_project_id(name), 'project_admin')
  );
create policy uploads_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'uploads'
    and public.has_project_role(public.storage_path_project_id(name), 'project_admin')
  );
create policy uploads_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'uploads'
    and public.has_project_role(public.storage_path_project_id(name), 'project_admin')
  );
