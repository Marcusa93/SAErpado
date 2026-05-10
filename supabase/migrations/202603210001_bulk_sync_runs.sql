create table if not exists public.bulk_sync_runs (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'sae',
  trigger_type text not null
    check (trigger_type in ('manual', 'scheduled')),
  status text not null
    check (status in ('running', 'success', 'partial', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  processed_cases integer not null default 0,
  cases_with_news integer not null default 0,
  total_movements_read integer not null default 0,
  total_new_movements integer not null default 0,
  total_duplicate_movements integer not null default 0,
  failures jsonb not null default '[]'::jsonb,
  raw_meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_bulk_sync_runs_owner_started_at
  on public.bulk_sync_runs(owner_user_id, started_at desc);

create unique index if not exists uniq_bulk_sync_runs_owner_running
  on public.bulk_sync_runs(owner_user_id)
  where status = 'running';

alter table public.bulk_sync_runs enable row level security;

create policy "bulk_sync_runs own access"
on public.bulk_sync_runs
for all
using (owner_user_id = auth.uid())
with check (owner_user_id = auth.uid());
