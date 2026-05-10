create table if not exists public.operational_events (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  source_type text not null,
  source_movement_id uuid references public.case_movements(id) on delete set null,
  source_document_id uuid references public.case_documents(id) on delete set null,
  related_movement_id uuid references public.case_movements(id) on delete set null,
  event_type text not null,
  title text not null,
  summary text,
  why_it_matters text,
  suggested_action text,
  urgency text not null default 'media',
  attention_score integer not null default 0,
  status text not null default 'new',
  ai_generated boolean not null default false,
  dedupe_key text not null,
  detected_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  converted_task_id uuid references public.case_tasks(id) on delete set null,
  dismissed_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_user_id, dedupe_key)
);

alter table public.operational_events
drop constraint if exists operational_events_source_type_check;

alter table public.operational_events
add constraint operational_events_source_type_check
check (source_type in ('movement', 'document', 'ai', 'sync'));

alter table public.operational_events
drop constraint if exists operational_events_event_type_check;

alter table public.operational_events
add constraint operational_events_event_type_check
check (
  event_type in (
    'new_movement',
    'important_movement',
    'new_document',
    'state_change',
    'ai_attention',
    'task_suggestion'
  )
);

alter table public.operational_events
drop constraint if exists operational_events_urgency_check;

alter table public.operational_events
add constraint operational_events_urgency_check
check (urgency in ('baja', 'media', 'alta', 'critica'));

alter table public.operational_events
drop constraint if exists operational_events_status_check;

alter table public.operational_events
add constraint operational_events_status_check
check (
  status in (
    'new',
    'in_review',
    'accepted',
    'converted_to_task',
    'dismissed',
    'auto_resolved'
  )
);

create index if not exists idx_operational_events_case
on public.operational_events(tracked_case_id);

create index if not exists idx_operational_events_status
on public.operational_events(status);

create index if not exists idx_operational_events_detected
on public.operational_events(detected_at desc);

create index if not exists idx_operational_events_related_movement
on public.operational_events(related_movement_id);

drop trigger if exists set_operational_events_updated_at on public.operational_events;

create trigger set_operational_events_updated_at
before update on public.operational_events
for each row
execute function public.set_updated_at();

alter table public.operational_events enable row level security;

drop policy if exists "operational_events own access" on public.operational_events;

create policy "operational_events own access"
on public.operational_events
for all
using (
  owner_user_id = auth.uid()
  and exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = operational_events.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  owner_user_id = auth.uid()
  and exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = operational_events.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);
