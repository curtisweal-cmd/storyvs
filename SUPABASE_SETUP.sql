-- StoryVerse one-time Supabase SQL setup.
-- Paste this entire file into Supabase SQL Editor and run once.
-- For CLI deployments, use the timestamped migration files instead; do not run both paths.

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


-- StoryVerse core application schema.
-- Safe to apply after the subscription migration; all objects are idempotent.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'A creator' check (char_length(name) <= 60),
  about text not null default '' check (char_length(about) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.stories (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null default 'A creator' check (char_length(author) <= 60),
  title text not null check (char_length(title) between 1 and 200),
  genre text not null default 'Other' check (char_length(genre) <= 60),
  description text not null default '' check (char_length(description) <= 2000),
  body text not null default '' check (char_length(body) <= 500000),
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ideas (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null default 'A creator' check (char_length(author) <= 60),
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.art (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  author text not null default 'A creator' check (char_length(author) <= 60),
  title text not null check (char_length(title) between 1 and 120),
  type text not null default 'Other' check (char_length(type) <= 60),
  image_url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 5 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists stories_public_recent_idx on public.stories (updated_at desc) where published = true;
create index if not exists stories_owner_recent_idx on public.stories (user_id, updated_at desc);
create index if not exists ideas_recent_idx on public.ideas (created_at desc);
create index if not exists art_recent_idx on public.art (created_at desc);

alter table public.profiles enable row level security;
alter table public.stories enable row level security;
alter table public.ideas enable row level security;
alter table public.art enable row level security;
alter table public.wallets enable row level security;

drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable" on public.profiles for select to anon, authenticated using (true);
drop policy if exists "Creators can insert their profile" on public.profiles;
create policy "Creators can insert their profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Creators can update their profile" on public.profiles;
create policy "Creators can update their profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Published stories and own drafts are readable" on public.stories;
drop policy if exists "people read their own stories" on public.stories;
create policy "people read their own stories" on public.stories for select to authenticated using (user_id = (select auth.uid()));
-- Everyone reads published stories through this, which leaves out the plan and the first draft.
create or replace function public.sv_published_stories()
returns table (id bigint, user_id uuid, author_id text, title text, genre text, description text, body text,
  published boolean, ai_generated boolean, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id::bigint, s.user_id, s.author_id::text, s.title::text, s.genre::text, s.description::text,
         coalesce(nullif(s.edited_body, ''), s.body)::text, true, s.ai_generated, s.created_at, s.updated_at
    from public.stories s where s.published order by s.updated_at desc limit 200;
$$;
revoke all on function public.sv_published_stories() from public;
grant execute on function public.sv_published_stories() to anon, authenticated;
drop policy if exists "Creators can create stories" on public.stories;
create policy "Creators can create stories" on public.stories for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Creators can update own stories" on public.stories;
create policy "Creators can update own stories" on public.stories for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Creators can delete own stories" on public.stories;
create policy "Creators can delete own stories" on public.stories for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Suggestions are publicly readable" on public.ideas;
create policy "Suggestions are publicly readable" on public.ideas for select to anon, authenticated using (true);
drop policy if exists "Signed-in creators can post suggestions" on public.ideas;
create policy "Signed-in creators can post suggestions" on public.ideas for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Creators can delete own suggestions" on public.ideas;
create policy "Creators can delete own suggestions" on public.ideas for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Artwork is publicly readable" on public.art;
create policy "Artwork is publicly readable" on public.art for select to anon, authenticated using (true);
drop policy if exists "Creators can upload artwork records" on public.art;
create policy "Creators can upload artwork records" on public.art for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Creators can delete own artwork records" on public.art;
create policy "Creators can delete own artwork records" on public.art for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Creators can read own wallet" on public.wallets;
create policy "Creators can read own wallet" on public.wallets for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete on public.wallets from anon, authenticated;
grant select on public.wallets to authenticated;

-- Create the profile and starter wallet automatically for new accounts.
create or replace function public.sv_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(coalesce(new.email,''),'@',1), 'A creator'))
  on conflict (id) do nothing;
  insert into public.wallets (user_id, balance)
  values (new.id, 5)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists sv_on_auth_user_created on auth.users;
create trigger sv_on_auth_user_created
  after insert on auth.users
  for each row execute function public.sv_handle_new_user();

-- Backfill existing accounts without overwriting balances or profile data.
insert into public.profiles (id, name)
select id, coalesce(nullif(raw_user_meta_data->>'name',''), split_part(coalesce(email,''),'@',1), 'A creator')
from auth.users on conflict (id) do nothing;
insert into public.wallets (user_id, balance)
select id, 5 from auth.users on conflict (user_id) do nothing;

-- Atomic credit spending/refunds. These RPCs are only callable by the AI Edge Function.
create or replace function public.sv_spend_credit(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_balance integer;
begin
  update public.wallets set balance = balance - 1, updated_at = now()
  where user_id = p_user and balance > 0
  returning balance into v_balance;
  return v_balance;
end;
$$;

create or replace function public.sv_refund_credit(p_user uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare v_balance integer;
begin
  update public.wallets set balance = balance + 1, updated_at = now()
  where user_id = p_user
  returning balance into v_balance;
  return v_balance;
end;
$$;

revoke all on function public.sv_spend_credit(uuid) from public, anon, authenticated;
revoke all on function public.sv_refund_credit(uuid) from public, anon, authenticated;
grant execute on function public.sv_spend_credit(uuid) to service_role;
grant execute on function public.sv_refund_credit(uuid) to service_role;

-- Public image URLs are intentional; writes remain scoped to each user's folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('art', 'art', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

drop policy if exists "Artwork images are publicly readable" on storage.objects;
create policy "Artwork images are publicly readable" on storage.objects for select using (bucket_id = 'art');
drop policy if exists "Creators upload artwork to their own folder" on storage.objects;
create policy "Creators upload artwork to their own folder" on storage.objects for insert to authenticated
with check (bucket_id = 'art' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Creators update artwork in their own folder" on storage.objects;
create policy "Creators update artwork in their own folder" on storage.objects for update to authenticated
using (bucket_id = 'art' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'art' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Creators delete artwork in their own folder" on storage.objects;
create policy "Creators delete artwork in their own folder" on storage.objects for delete to authenticated
using (bucket_id = 'art' and (storage.foldername(name))[1] = auth.uid()::text);
