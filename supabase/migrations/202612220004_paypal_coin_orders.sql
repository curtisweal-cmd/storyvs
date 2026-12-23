-- PayPal coin-pack orders. Additive only: no existing table, function or policy
-- is altered, and the Stripe paths (payments, storyverse-billing, its webhook)
-- are untouched.

create table if not exists public.paypal_orders (
  id uuid primary key default gen_random_uuid(),
  paypal_order_id text not null unique,
  paypal_capture_id text,
  user_id uuid not null references auth.users(id) on delete cascade,
  pack_id text not null,
  credits integer not null check (credits > 0),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'cad',
  status text not null default 'pending'
    check (status in ('pending', 'captured', 'credited', 'failed')),
  credited boolean not null default false,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists paypal_orders_user_idx
  on public.paypal_orders (user_id, created_at desc);

alter table public.paypal_orders enable row level security;
revoke all on public.paypal_orders from anon, public;
revoke insert, update, delete on public.paypal_orders from authenticated;
grant select on public.paypal_orders to authenticated;
grant all on public.paypal_orders to service_role;

drop policy if exists "read own paypal orders" on public.paypal_orders;
create policy "read own paypal orders"
  on public.paypal_orders for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.sv_open_paypal_order(
  p_paypal_order_id text,
  p_user uuid,
  p_pack text,
  p_credits integer,
  p_amount integer,
  p_currency text default 'cad'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  insert into public.paypal_orders as po
    (paypal_order_id, user_id, pack_id, credits, amount_cents, currency, status)
  values
    (p_paypal_order_id, p_user, p_pack, p_credits, p_amount, lower(p_currency), 'pending')
  on conflict (paypal_order_id) do update
    set updated_at = now()
  returning po.id into v_id;
  return v_id;
end;
$$;

create or replace function public.sv_credit_paypal_order(
  p_paypal_order_id text,
  p_paypal_capture_id text,
  p_user uuid,
  p_pack text,
  p_credits integer,
  p_amount integer,
  p_currency text default 'cad'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance integer;
  v_credited boolean;
  v_found boolean;
begin
  insert into public.paypal_orders
    (paypal_order_id, paypal_capture_id, user_id, pack_id, credits,
     amount_cents, currency, status, credited, updated_at)
  values
    (p_paypal_order_id, p_paypal_capture_id, p_user, p_pack, p_credits,
     p_amount, lower(p_currency), 'captured', false, now())
  on conflict (paypal_order_id) do nothing;

  select credited into v_credited
  from public.paypal_orders
  where paypal_order_id = p_paypal_order_id
  for update;

  v_found := found;

  if v_found and v_credited then
    select balance into v_balance from public.wallets where user_id = p_user;
    return coalesce(v_balance, 0);
  end if;

  update public.wallets
     set balance = balance + p_credits, updated_at = now()
   where user_id = p_user
  returning balance into v_balance;

  if v_balance is null then
    insert into public.wallets (user_id, balance)
    values (p_user, 5 + p_credits)
    on conflict (user_id) do update
      set balance = public.wallets.balance + p_credits, updated_at = now()
    returning balance into v_balance;
  end if;

  update public.paypal_orders
     set credited = true, status = 'credited', updated_at = now(), last_error = null
   where paypal_order_id = p_paypal_order_id;

  return v_balance;
end;
$$;

revoke all on function public.sv_open_paypal_order(text, uuid, text, integer, integer, text)
  from public, anon, authenticated;
revoke all on function public.sv_credit_paypal_order(text, text, uuid, text, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.sv_open_paypal_order(text, uuid, text, integer, integer, text)
  to service_role;
grant execute on function public.sv_credit_paypal_order(text, text, uuid, text, integer, integer, text)
  to service_role;
