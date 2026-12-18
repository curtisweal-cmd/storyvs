-- StoryVerse recurring membership foundation.
-- Apply this migration in the Supabase SQL editor before deploying the billing functions.

create table if not exists public.storyverse_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  stripe_price_id text,
  status text not null default 'inactive',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.storyverse_subscriptions enable row level security;

drop policy if exists "Users can read their own StoryVerse membership" on public.storyverse_subscriptions;
create policy "Users can read their own StoryVerse membership"
  on public.storyverse_subscriptions for select
  to authenticated using (auth.uid() = user_id);

-- Only service-role Edge Functions may write membership state.
revoke insert, update, delete on public.storyverse_subscriptions from anon, authenticated;
grant select on public.storyverse_subscriptions to authenticated;

create table if not exists public.storyverse_billing_events (
  stripe_event_id text primary key,
  event_type text not null,
  received_at timestamptz not null default now(),
  handled boolean not null default false,
  note text
);
alter table public.storyverse_billing_events enable row level security;
revoke all on public.storyverse_billing_events from anon, authenticated;

-- Plus members receive 100 AI writing generations per billing period.
alter table public.storyverse_subscriptions
  add column if not exists current_period_start timestamptz;

create table if not exists public.storyverse_ai_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  period_start timestamptz not null,
  used integer not null default 0 check (used >= 0)
);
alter table public.storyverse_ai_usage enable row level security;
revoke all on public.storyverse_ai_usage from anon, authenticated;

create or replace function public.sv_spend_plus_credit(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start timestamptz;
  v_used integer;
begin
  select current_period_start into v_start
  from public.storyverse_subscriptions
  where user_id = p_user
    and status in ('active','trialing')
    and current_period_end > now();

  if v_start is null then
    return jsonb_build_object('member', false, 'allowed', false, 'remaining', 0);
  end if;

  insert into public.storyverse_ai_usage(user_id, period_start, used)
  values (p_user, v_start, 1)
  on conflict (user_id) do update
    set period_start = excluded.period_start,
        used = case
          when public.storyverse_ai_usage.period_start <> excluded.period_start then 1
          else public.storyverse_ai_usage.used + 1
        end
    where public.storyverse_ai_usage.period_start <> excluded.period_start
       or public.storyverse_ai_usage.used < 100
  returning used into v_used;

  if v_used is null then
    select used into v_used from public.storyverse_ai_usage where user_id = p_user;
    return jsonb_build_object('member', true, 'allowed', false, 'remaining', greatest(0, 100 - v_used));
  end if;

  return jsonb_build_object('member', true, 'allowed', true, 'remaining', greatest(0, 100 - v_used));
end;
$$;

create or replace function public.sv_refund_plus_credit(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_used integer;
begin
  update public.storyverse_ai_usage
    set used = greatest(0, used - 1)
    where user_id = p_user
      and period_start = (
        select current_period_start from public.storyverse_subscriptions where user_id = p_user
      )
    returning used into v_used;
  return coalesce(v_used, 0);
end;
$$;

revoke all on function public.sv_spend_plus_credit(uuid) from public, anon, authenticated;
revoke all on function public.sv_refund_plus_credit(uuid) from public, anon, authenticated;
grant execute on function public.sv_spend_plus_credit(uuid) to service_role;
grant execute on function public.sv_refund_plus_credit(uuid) to service_role;
