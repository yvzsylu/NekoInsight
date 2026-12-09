-- Value ranges per column (min/max as text), filled by profile-source for
-- orderable, non-sensitive columns. The report planner uses them to map
-- relative dates ("son 3 ay") onto the data that actually exists.
alter table public.dataset_columns
  add column min_value text check (min_value is null or length(min_value) <= 200),
  add column max_value text check (max_value is null or length(max_value) <= 200);
