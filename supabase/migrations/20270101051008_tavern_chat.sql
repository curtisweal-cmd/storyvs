-- The Tavern's text chat, on trial for the owner and the beta testers. Safe to run twice. It changes no existing table.
-- Four shared channels, and one table for each beta tester that only that tester and the owner can read.
create table if not exists public.tavern_messages (
  id bigint generated always as identity primary key,
  room text not null check (char_length(room) <= 60),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  author text not null default '' check (char_length(author) <= 80),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists tavern_messages_room_idx on public.tavern_messages (room, id desc);
create index if not exists tavern_messages_user_idx on public.tavern_messages (user_id, created_at desc);
alter table public.tavern_messages enable row level security;

-- Who may sit in a room. The owner: every channel and every tester's table. A beta tester: the channels and their own table.
create or replace function public.tavern_can(p_room text)
returns boolean language sql stable security definer set search_path to ''
as $function$
  select (select auth.uid()) is not null and (
    (p_room in ('tavern-general', 'looking-for-group', 'character-forge', 'dice-and-drama')
      and (public.is_admin() or exists (select 1 from public.storyverse_subscriptions s where s.user_id = (select auth.uid()) and s.status = 'beta')))
    or exists (select 1 from public.storyverse_subscriptions s
      where s.status = 'beta' and p_room = 'table:' || s.user_id::text
        and (public.is_admin() or s.user_id = (select auth.uid())))
  )
$function$;
revoke all on function public.tavern_can(text) from public, anon;
grant execute on function public.tavern_can(text) to authenticated;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tavern_messages' and policyname = 'read rooms you may sit in') then
    create policy "read rooms you may sit in" on public.tavern_messages for select to authenticated using (public.tavern_can(room));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tavern_messages' and policyname = 'speak in rooms you may sit in') then
    create policy "speak in rooms you may sit in" on public.tavern_messages for insert to authenticated with check (user_id = (select auth.uid()) and public.tavern_can(room));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tavern_messages' and policyname = 'take back your own words') then
    create policy "take back your own words" on public.tavern_messages for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));
  end if;
end $$;
revoke all on public.tavern_messages from public, anon, authenticated;
grant select, delete on public.tavern_messages to authenticated;
grant insert (room, body) on public.tavern_messages to authenticated;

-- The name comes from the account, so nobody can speak as someone else. At most 15 messages a minute each.
create or replace function public.tavern_before_message()
returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  new.created_at := now();
  new.author := coalesce((select nullif(left(btrim(p.name), 80), '') from public.profiles p where p.id = new.user_id), 'Traveller');
  if (select count(*) from public.tavern_messages m where m.user_id = new.user_id and m.created_at > now() - interval '1 minute') >= 15 then
    raise exception 'That was a lot of messages at once. Wait a minute and try again.';
  end if;
  return new;
end;
$function$;
revoke all on function public.tavern_before_message() from public, anon, authenticated;
create or replace trigger tavern_before_message before insert on public.tavern_messages
  for each row execute function public.tavern_before_message();

-- The rooms this person may open, with the newest message number, so the page can mark what is new. Nobody else gets a list.
create or replace function public.tavern_rooms()
returns table (room text, name text, kind text, mine boolean, last_id bigint)
language sql stable security definer set search_path to ''
as $function$
  select r.room, r.name, r.kind, r.mine, (select max(m.id) from public.tavern_messages m where m.room = r.room)
  from (
    select c.room, c.room as name, 'channel' as kind, false as mine, c.n as n
      from (values ('tavern-general', 1), ('looking-for-group', 2), ('character-forge', 3), ('dice-and-drama', 4)) as c(room, n)
    union all
    select 'table:' || s.user_id::text, coalesce(nullif(left(btrim(p.name), 80), ''), 'Beta tester'), 'table', s.user_id = (select auth.uid()), 10
      from public.storyverse_subscriptions s left join public.profiles p on p.id = s.user_id where s.status = 'beta'
  ) r
  where public.tavern_can(r.room)
  order by r.n, r.mine desc, r.name
$function$;
revoke all on function public.tavern_rooms() from public, anon;
grant execute on function public.tavern_rooms() to authenticated;
notify pgrst, 'reload schema';
