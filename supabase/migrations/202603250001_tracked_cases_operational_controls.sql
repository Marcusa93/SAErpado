alter table public.tracked_cases
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id) on delete set null,
  add column if not exists follow_up_enabled boolean not null default true;

create index if not exists tracked_cases_archived_at_idx
  on public.tracked_cases (archived_at desc);

create index if not exists tracked_cases_follow_up_enabled_idx
  on public.tracked_cases (follow_up_enabled);

