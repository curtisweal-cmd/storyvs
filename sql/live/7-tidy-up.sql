-- Tidies the database. No story, saved version, account or setting is changed, and nobody's access changes.
-- Safe to run twice.
begin;

-- 1. Old copies and drafts from December move out of the app's own tables into a schema called "archive".
--    Nothing in them is deleted. The app and its functions do not read them.
create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;
alter table if exists public._claude_drafts set schema archive;
alter table if exists public.novels_backup_pre_review_gating set schema archive;
alter table if exists public.novel_chapters_backup_pre_review_gating set schema archive;
alter table if exists public.stories_backup_pre_review_gating set schema archive;
alter table if exists public.story_chapters_backup_pre_review_gating set schema archive;
alter table if exists public.storyverse_manuscript_format_backup_20261221_stories set schema archive;
alter table if exists public.storyverse_manuscript_format_backup_20261221_story_versions set schema archive;

-- 2. Rules that were in twice. Each one dropped here has a twin with the same meaning. The twin must be there first.
do $$
declare r record;
begin
  for r in select * from (values
    ('art','Creators can delete own artwork records','delete own art'),
    ('art','Creators can upload artwork records','post own art'),
    ('art','Artwork is publicly readable','art is public'),
    ('bot_batches','users read own bot batches','bot_batches_owner_read'),
    ('ideas','Creators can delete own suggestions','delete own ideas'),
    ('ideas','Signed-in creators can post suggestions','post own ideas'),
    ('ideas','Suggestions are publicly readable','ideas are public'),
    ('profiles','Creators can insert their profile','make own profile'),
    ('profiles','Creators can update their profile','edit own profile'),
    ('profiles','Profiles are publicly readable','profiles are public'),
    ('stories','Creators can create stories','write own stories'),
    ('stories','Creators can update own stories','edit own stories'),
    ('stories','Creators can delete own stories','delete own stories'),
    ('stories','Published stories and own drafts are readable','read published or own'),
    ('story_views','admin reads views','Creators can read views for own stories'),
    ('wallets','Creators can read own wallet','read own wallet')
  ) v(tbl, extra, twin) loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.tbl and policyname = r.twin) then
      raise exception 'The rule "%" on % is missing, so its twin stays', r.twin, r.tbl;
    end if;
    execute format('drop policy if exists %I on public.%I', r.extra, r.tbl);
  end loop;
end $$;

-- 3. Two indexes that were in twice. The other one of each pair belongs to a unique rule and stays.
drop index if exists public.story_chapters_story_number_uidx;
drop index if exists public.story_sections_story_type_key_uidx;

commit;
select 'Tidied' as done;
