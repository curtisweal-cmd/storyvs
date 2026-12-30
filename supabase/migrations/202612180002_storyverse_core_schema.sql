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
create policy "Published stories and own drafts are readable" on public.stories for select to anon, authenticated using (published = true or auth.uid() = user_id);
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
