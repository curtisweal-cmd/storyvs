-- Explicitly track the credit purchase ledger schema in source control.
create table if not exists public.purchases (
  stripe_session_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  pack text,
  credits integer not null check (credits >= 0),
  amount integer check (amount is null or amount >= 0),
  currency text,
  created_at timestamptz not null default now()
);

alter table public.purchases enable row level security;
revoke all on public.purchases from anon, public;
revoke insert, update, delete on public.purchases from authenticated;
grant select on public.purchases to authenticated;
grant all on public.purchases to service_role;

drop policy if exists "read own purchases" on public.purchases;
create policy "read own purchases"
  on public.purchases for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "admin read purchases" on public.purchases;
create policy "admin read purchases"
  on public.purchases for select to authenticated
  using ((select public.is_admin()));
