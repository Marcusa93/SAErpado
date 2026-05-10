alter table public.operational_events
  add column if not exists source_notification_id uuid references public.case_notifications(id) on delete set null,
  add column if not exists expires_at timestamptz;

create index if not exists operational_events_source_notification_idx
  on public.operational_events (source_notification_id);

create index if not exists operational_events_expires_at_idx
  on public.operational_events (expires_at);
