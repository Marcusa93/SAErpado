create table if not exists public.operational_action_suggestions (
  id uuid primary key default gen_random_uuid(),
  tracked_case_id uuid not null references public.tracked_cases(id) on delete cascade,
  related_movement_id uuid references public.case_movements(id) on delete set null,
  source_sync_log_id uuid references public.sync_logs(id) on delete set null,
  accepted_task_id uuid references public.case_tasks(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,

  source text not null default 'ai_brief',
  reason text not null,
  title text not null,
  description text,
  priority text not null default 'media',
  suggested_for timestamptz,
  status text not null default 'pending_review',
  fingerprint text not null,
  raw_payload jsonb not null default '{}'::jsonb,

  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (tracked_case_id, fingerprint)
);

alter table public.operational_action_suggestions
drop constraint if exists operational_action_suggestions_source_check;

alter table public.operational_action_suggestions
add constraint operational_action_suggestions_source_check
check (source in ('ai_brief'));

alter table public.operational_action_suggestions
drop constraint if exists operational_action_suggestions_reason_check;

alter table public.operational_action_suggestions
add constraint operational_action_suggestions_reason_check
check (reason in ('next_step', 'attention_point', 'suggested_task'));

alter table public.operational_action_suggestions
drop constraint if exists operational_action_suggestions_priority_check;

alter table public.operational_action_suggestions
add constraint operational_action_suggestions_priority_check
check (priority in ('baja', 'media', 'alta', 'critica'));

alter table public.operational_action_suggestions
drop constraint if exists operational_action_suggestions_status_check;

alter table public.operational_action_suggestions
add constraint operational_action_suggestions_status_check
check (status in ('pending_review', 'accepted', 'dismissed', 'converted_to_task'));

create index if not exists idx_operational_action_suggestions_case
on public.operational_action_suggestions(tracked_case_id);

create index if not exists idx_operational_action_suggestions_status
on public.operational_action_suggestions(status);

create index if not exists idx_operational_action_suggestions_sync_log
on public.operational_action_suggestions(source_sync_log_id);

drop trigger if exists set_operational_action_suggestions_updated_at on public.operational_action_suggestions;

create trigger set_operational_action_suggestions_updated_at
before update on public.operational_action_suggestions
for each row
execute function public.set_updated_at();

alter table public.operational_action_suggestions enable row level security;

drop policy if exists "operational_action_suggestions via tracked_case" on public.operational_action_suggestions;

create policy "operational_action_suggestions via tracked_case"
on public.operational_action_suggestions
for all
using (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = operational_action_suggestions.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.tracked_cases
    where tracked_cases.id = operational_action_suggestions.tracked_case_id
      and tracked_cases.owner_user_id = auth.uid()
  )
);
