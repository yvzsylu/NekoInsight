-- Cover foreign keys flagged by the Supabase performance advisor (cascades and joins on these columns).
create index if not exists data_sources_created_by_idx on public.data_sources (created_by);
create index if not exists metrics_created_by_idx on public.metrics (created_by);
create index if not exists project_members_granted_by_idx on public.project_members (granted_by);
create index if not exists projects_created_by_idx on public.projects (created_by);
create index if not exists report_feedback_user_id_idx on public.report_feedback (user_id);
create index if not exists report_runs_report_id_version_idx on public.report_runs (report_id, version);
create index if not exists report_schedules_owner_id_idx on public.report_schedules (owner_id);
create index if not exists report_schedules_report_id_idx on public.report_schedules (report_id);
create index if not exists report_versions_created_by_idx on public.report_versions (created_by);
create index if not exists verified_queries_created_by_idx on public.verified_queries (created_by);
