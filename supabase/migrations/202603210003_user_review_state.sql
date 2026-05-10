create table if not exists public.user_review_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz,
  updated_at timestamptz not null default now()
);

create trigger set_user_review_state_updated_at
before update on public.user_review_state
for each row
execute function public.set_updated_at();

alter table public.user_review_state enable row level security;

create policy "user_review_state own access"
on public.user_review_state
for all
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
