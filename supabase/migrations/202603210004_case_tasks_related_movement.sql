alter table public.case_tasks
add column if not exists related_movement_id uuid references public.case_movements(id) on delete set null;

create index if not exists idx_case_tasks_related_movement on public.case_tasks(related_movement_id);
