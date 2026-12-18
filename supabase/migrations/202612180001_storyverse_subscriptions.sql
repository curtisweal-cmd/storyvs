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
