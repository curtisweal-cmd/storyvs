-- Character Forge characters kept on the owner's account. Safe to run twice. It changes no existing table.
-- Each person can only see, add and remove their own. Deleting an account deletes its characters.
create table if not exists public.account_characters (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id bigint not null check (id > 0),
  character jsonb not null check (
    jsonb_typeof(character) = 'object'
    and char_length(coalesce(character->>'name', '')) between 1 and 60
    and octet_length(character::text) <= 16000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.account_characters enable row level security;
revoke all on public.account_characters from public, anon, authenticated;
grant select, insert, delete on public.account_characters to authenticated;

drop policy if exists "people read their own characters" on public.account_characters;
create policy "people read their own characters" on public.account_characters
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "people add their own characters" on public.account_characters;
create policy "people add their own characters" on public.account_characters
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "people remove their own characters" on public.account_characters;
create policy "people remove their own characters" on public.account_characters
  for delete to authenticated using (user_id = (select auth.uid()));

-- No more than 100 characters each, so one account cannot fill the database.
create or replace function public.account_characters_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if not exists (select 1 from public.account_characters c where c.user_id = new.user_id and c.id = new.id)
     and (select count(*) from public.account_characters c where c.user_id = new.user_id) >= 100 then
    raise exception 'Your party is full (100 characters).';
  end if;
  return new;
end $$;
revoke all on function public.account_characters_limit() from public, anon, authenticated;
drop trigger if exists account_characters_limit on public.account_characters;
create trigger account_characters_limit before insert on public.account_characters
  for each row execute function public.account_characters_limit();
