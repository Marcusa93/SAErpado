create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.integration_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  provider text not null,
  username text not null,
  encrypted_secret text not null,
  status text not null default 'active' check (status in ('active', 'disabled', 'error')),
  last_login_at timestamptz,
  last_sync_at timestamptz,
  last_error text,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_user_id, provider, username)
);

create table if not exists public.tracked_cases (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  external_provider text not null default 'sae',
  external_case_id text,
  case_number text not null,
  caption text not null,
  court text,
  jurisdiction text,
  instance_level text,
  subject_matter text,
  procedural_status text,
  internal_status text not null default 'activo'
    check (internal_status in ('activo', 'en_seguimiento', 'pendiente_revision', 'cerrado', 'archivado')),
  priority text not null default 'media'
    check (priority in ('baja', 'media', 'alta', 'critica')),
  is_favorite boolean not null default false,
  tracked_since timestamptz not null default now(),
  last_synced_at timestamptz,
  last_activity_at timestamptz,
  last_reviewed_at timestamptz,
  notes text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.case_parties (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  role text not null,
  name text not null,
  document_id text,
  extra_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.case_movements (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  external_id text,
  movement_date timestamptz not null,
  title text not null,
  body text,
  movement_type text,
  source text not null default 'sae',
  source_url text,
  fingerprint text not null,
  raw_payload jsonb not null default '{}'::jsonb,
  detected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tracked_case_id, fingerprint)
);

create table if not exists public.case_notifications (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  related_movement_id uuid references public.case_movements(id) on delete set null,
  external_id text,
  notification_date timestamptz not null,
  subject text not null,
  body text,
  notification_type text,
  issuing_body text,
  source text not null default 'sae',
  source_url text,
  fingerprint text not null,
  is_reviewed boolean not null default false,
  review_status text not null default 'pendiente'
    check (review_status in ('pendiente', 'en_revision', 'revisada', 'descartada')),
  alert_status text not null default 'no_enviada'
    check (alert_status in ('no_enviada', 'enviada', 'omitida', 'error')),
  raw_payload jsonb not null default '{}'::jsonb,
  detected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tracked_case_id, fingerprint)
);

create table if not exists public.case_documents (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  related_movement_id uuid references public.case_movements(id) on delete set null,
  related_notification_id uuid references public.case_notifications(id) on delete set null,
  external_id text,
  name text not null,
  document_type text,
  mime_type text,
  external_url text,
  storage_path text,
  file_size_bytes bigint,
  fingerprint text not null,
  download_status text not null default 'pendiente'
    check (download_status in ('pendiente', 'descargado', 'error')),
  summary text,
  raw_payload jsonb not null default '{}'::jsonb,
  detected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (tracked_case_id, fingerprint)
);

create table if not exists public.case_tasks (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'pendiente'
    check (status in ('pendiente', 'en_progreso', 'completada', 'cancelada')),
  priority text not null default 'media'
    check (priority in ('baja', 'media', 'alta', 'critica')),
  due_at timestamptz,
  completed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  assigned_to uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sync_logs (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references auth.users(id) on delete cascade,
  tracked_case_id uuid references public.tracked_cases(id) on delete cascade,
  provider text not null default 'sae',
  connector_mode text not null
    check (connector_mode in ('request', 'browser', 'auto')),
  sync_scope text not null,
  status text not null
    check (status in ('started', 'success', 'partial', 'failed')),
  started_at timestamptz not null,
  finished_at timestamptz,
  items_read integer not null default 0,
  new_movements integer not null default 0,
  new_notifications integer not null default 0,
  new_documents integer not null default 0,
  error_message text,
  raw_meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.case_alerts (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  notification_id uuid references public.case_notifications(id) on delete set null,
  channel text not null default 'email',
  recipient text not null,
  summary text not null,
  sent_at timestamptz not null default now(),
  status text not null default 'no_enviada'
    check (status in ('no_enviada', 'enviada', 'omitida', 'error')),
  result text
);

create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create trigger set_integration_accounts_updated_at
before update on public.integration_accounts
for each row
execute function public.set_updated_at();

create trigger set_tracked_cases_updated_at
before update on public.tracked_cases
for each row
execute function public.set_updated_at();

create trigger set_case_tasks_updated_at
before update on public.case_tasks
for each row
execute function public.set_updated_at();

create index if not exists idx_tracked_cases_owner on public.tracked_cases(owner_user_id);
create index if not exists idx_tracked_cases_case_number on public.tracked_cases(case_number);
create index if not exists idx_tracked_cases_internal_status on public.tracked_cases(internal_status);
create index if not exists idx_tracked_cases_priority on public.tracked_cases(priority);
create index if not exists idx_tracked_cases_last_activity on public.tracked_cases(last_activity_at desc);

create index if not exists idx_case_movements_case on public.case_movements(tracked_case_id);
create index if not exists idx_case_movements_date on public.case_movements(movement_date desc);

create index if not exists idx_case_notifications_case on public.case_notifications(tracked_case_id);
create index if not exists idx_case_notifications_date on public.case_notifications(notification_date desc);
create index if not exists idx_case_notifications_review_status on public.case_notifications(review_status);
create index if not exists idx_case_notifications_alert_status on public.case_notifications(alert_status);

create index if not exists idx_case_documents_case on public.case_documents(tracked_case_id);
create index if not exists idx_case_tasks_case on public.case_tasks(tracked_case_id);
create index if not exists idx_case_tasks_status on public.case_tasks(status);
create index if not exists idx_case_tasks_due_at on public.case_tasks(due_at);
create index if not exists idx_sync_logs_case on public.sync_logs(tracked_case_id);
create index if not exists idx_sync_logs_started_at on public.sync_logs(started_at desc);

alter table public.profiles enable row level security;
alter table public.integration_accounts enable row level security;
alter table public.tracked_cases enable row level security;
alter table public.case_parties enable row level security;
alter table public.case_movements enable row level security;
alter table public.case_notifications enable row level security;
alter table public.case_documents enable row level security;
alter table public.case_tasks enable row level security;
alter table public.sync_logs enable row level security;
alter table public.case_alerts enable row level security;

create policy "profiles select own"
on public.profiles
for select
using (auth.uid() = id);

create policy "profiles update own"
on public.profiles
for update
using (auth.uid() = id);

create policy "integration_accounts own access"
on public.integration_accounts
for all
using (auth.uid() = owner_user_id)
with check (auth.uid() = owner_user_id);

create policy "tracked_cases own access"
on public.tracked_cases
for all
using (auth.uid() = owner_user_id)
with check (auth.uid() = owner_user_id);

create policy "case_parties via tracked_case"
on public.case_parties
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_parties.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_parties.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);

create policy "case_movements via tracked_case"
on public.case_movements
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_movements.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_movements.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);

create policy "case_notifications via tracked_case"
on public.case_notifications
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_notifications.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_notifications.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);

create policy "case_documents via tracked_case"
on public.case_documents
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_documents.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_documents.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);

create policy "case_tasks via tracked_case"
on public.case_tasks
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_tasks.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_tasks.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);

create policy "sync_logs own access"
on public.sync_logs
for all
using (
  owner_user_id = auth.uid()
  or exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = sync_logs.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  owner_user_id = auth.uid()
  or exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = sync_logs.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);

create policy "case_alerts via tracked_case"
on public.case_alerts
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_alerts.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = case_alerts.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);
