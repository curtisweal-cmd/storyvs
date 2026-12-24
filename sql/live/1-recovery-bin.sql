-- StoryVerse: Recovery bin, and a first saved version for stories that have none.
-- Paste all of this into the Supabase SQL Editor and press Run. It is safe to run twice.
begin;
-- Recovery bin (decision D-06): a deleted story and everything saved with it can be brought back for 30 days.
--
-- A copy is taken by a trigger, so every way of deleting a story is covered: the app, the Admin page and
-- older copies of the app. Nothing that reads public.stories has to change, because a deleted story
-- really does leave that table.

create table if not exists public.deleted_stories (
  story_id   bigint primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null,
  genre      text,
  deleted_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  contents   jsonb not null
);
create index if not exists deleted_stories_owner_idx on public.deleted_stories (user_id, deleted_at desc);
create index if not exists deleted_stories_expiry_idx on public.deleted_stories (expires_at);

-- Reached only through the functions below. The copy holds readers' ids from story_views.
alter table public.deleted_stories enable row level security;
revoke all on table public.deleted_stories from public, anon, authenticated;
grant select, insert, update, delete on table public.deleted_stories to service_role;

create or replace function public.sv_keep_deleted_story()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
begin
  -- When a whole account is deleted its stories go too, and nothing of them may be kept.
  if not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;
  insert into public.deleted_stories (story_id, user_id, title, genre, contents)
  values (old.id, old.user_id, old.title, old.genre, jsonb_build_object(
    'story', to_jsonb(old),
    'story_versions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at, t.id), '[]') from public.story_versions t where t.story_id = old.id),
    'story_chapters', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.story_chapters t where t.story_id = old.id),
    'story_chapter_versions', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.story_chapter_versions t join public.story_chapters c on c.id = t.chapter_id where c.story_id = old.id),
    'story_sections', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.story_sections t where t.story_id = old.id),
    'story_series', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.story_series t where t.story_id = old.id),
    'story_views', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.story_views t where t.story_id = old.id),
    'creator_rewards', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.creator_rewards t where t.story_id = old.id),
    'novel_story_sync_state', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.novel_story_sync_state t where t.story_id = old.id),
    'novels', (select coalesce(jsonb_agg(t.novel_id), '[]') from public.novels t where t.story_id = old.id)
  ));
  return old;
end;
$function$;

drop trigger if exists sv_keep_deleted_story on public.stories;
create trigger sv_keep_deleted_story before delete on public.stories
  for each row execute function public.sv_keep_deleted_story();

create or replace function public.sv_recovery_list()
returns table (story_id bigint, title text, genre text, words integer, versions integer, deleted_at timestamptz, expires_at timestamptz)
language sql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $function$
  select d.story_id, d.title, d.genre,
         coalesce(array_length(regexp_split_to_array(nullif(btrim(d.contents->'story'->>'body', E' \n\r\t'), ''), E'\\s+'), 1), 0),
         jsonb_array_length(d.contents->'story_versions'), d.deleted_at, d.expires_at
    from public.deleted_stories d
   where d.user_id = (select auth.uid()) and d.expires_at > now()
   order by d.deleted_at desc
$function$;

-- Puts the story back under its old id. It always comes back private: publishing stays the author's choice.
create or replace function public.sv_restore_story(p_story_id bigint)
returns bigint
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  d public.deleted_stories%rowtype;
  c jsonb;
begin
  select * into d from public.deleted_stories
   where story_id = p_story_id and user_id = (select auth.uid()) and expires_at > now()
   for update;
  if not found then raise exception 'This story is not in your Recovery bin.'; end if;
  c := d.contents;

  -- Private on the way in, so the reward trigger does not pay out. The old reward row then stops a second payment.
  insert into public.stories overriding system value
    select * from jsonb_populate_record(null::public.stories, (c->'story') || '{"published": false}');
  insert into public.creator_rewards select * from jsonb_populate_recordset(null::public.creator_rewards, c->'creator_rewards');
  insert into public.story_versions overriding system value
    select * from jsonb_populate_recordset(null::public.story_versions, c->'story_versions') v order by v.created_at, v.id;
  insert into public.story_chapters select * from jsonb_populate_recordset(null::public.story_chapters, c->'story_chapters');
  insert into public.story_chapter_versions select * from jsonb_populate_recordset(null::public.story_chapter_versions, c->'story_chapter_versions');
  insert into public.story_sections select * from jsonb_populate_recordset(null::public.story_sections, c->'story_sections');
  insert into public.story_series
    select * from jsonb_populate_recordset(null::public.story_series,
      (select coalesce(jsonb_agg(s || '{"active": false, "lock_until": null}'), '[]') from jsonb_array_elements(c->'story_series') s));
  insert into public.story_views overriding system value
    select * from jsonb_populate_recordset(null::public.story_views, c->'story_views');
  update public.novels n set story_id = d.story_id
   where n.story_id is null and n.novel_id in (select x::uuid from jsonb_array_elements_text(c->'novels') x);
  insert into public.novel_story_sync_state
    select s.* from jsonb_populate_recordset(null::public.novel_story_sync_state, c->'novel_story_sync_state') s
     join public.novels n on n.novel_id = s.novel_id and n.story_id = d.story_id
    on conflict do nothing;

  delete from public.deleted_stories where story_id = d.story_id;
  return d.story_id;
end;
$function$;

create or replace function public.sv_delete_story_for_good(p_story_id bigint)
returns boolean
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
begin
  delete from public.deleted_stories where story_id = p_story_id and user_id = (select auth.uid());
  return found;
end;
$function$;

create or replace function public.sv_empty_expired_recovery()
returns integer
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare n integer;
begin
  delete from public.deleted_stories where expires_at <= now();
  get diagnostics n = row_count;
  return n;
end;
$function$;

revoke all on function public.sv_keep_deleted_story() from public, anon, authenticated;
revoke all on function public.sv_empty_expired_recovery() from public, anon, authenticated;
grant execute on function public.sv_empty_expired_recovery() to service_role;
revoke all on function public.sv_recovery_list() from public, anon;
revoke all on function public.sv_restore_story(bigint) from public, anon;
revoke all on function public.sv_delete_story_for_good(bigint) from public, anon;
grant execute on function public.sv_recovery_list() to authenticated;
grant execute on function public.sv_restore_story(bigint) to authenticated;
grant execute on function public.sv_delete_story_for_good(bigint) to authenticated;

-- Once a day, remove what is past its 30 days. Skipped where pg_cron is not installed, such as a test database.
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('storyverse-empty-recovery-bin', '20 9 * * *', 'select public.sv_empty_expired_recovery()');
  end if;
end
$do$;

-- A first saved version for every story that has none.
insert into public.story_versions (story_id, user_id, title, genre, description, body, story_plan)
select s.id, s.user_id, coalesce(s.title, 'Untitled'), coalesce(s.genre, 'Other'), coalesce(s.description, ''),
       coalesce(s.body, ''), coalesce(s.story_plan, '{}'::jsonb)
  from public.stories s
 where not exists (select 1 from public.story_versions v where v.story_id = s.id)
   and btrim(coalesce(s.body, '')) <> '';
commit;

select 'Done. Recovery bin is on.' as result, (select count(*) from public.stories) as stories,
       (select count(*) from public.stories s where not exists (select 1 from public.story_versions v where v.story_id = s.id)) as stories_without_a_version;
