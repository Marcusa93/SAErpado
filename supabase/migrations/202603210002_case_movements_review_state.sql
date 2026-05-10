alter table public.case_movements
  add column if not exists is_reviewed boolean not null default false,
  add column if not exists review_status text not null default 'pendiente',
  add column if not exists reviewed_at timestamptz,
  add column if not exists import_sync_log_id uuid;

update public.case_movements
set
  is_reviewed = coalesce(is_reviewed, false),
  review_status = case
    when coalesce(is_reviewed, false) then 'revisada'
    else 'pendiente'
  end
where true;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'case_movements_review_status_check'
  ) then
    alter table public.case_movements
      add constraint case_movements_review_status_check
      check (review_status in ('pendiente', 'revisada'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'case_movements_import_sync_log_id_fkey'
  ) then
    alter table public.case_movements
      add constraint case_movements_import_sync_log_id_fkey
      foreign key (import_sync_log_id)
      references public.sync_logs(id)
      on delete set null;
  end if;
end $$;

create index if not exists idx_case_movements_pending_review
  on public.case_movements(tracked_case_id, detected_at desc)
  where is_reviewed = false;

create index if not exists idx_case_movements_import_sync_log
  on public.case_movements(import_sync_log_id);
