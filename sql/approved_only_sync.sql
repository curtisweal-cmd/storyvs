-- approved_only_sync.sql
--
-- BRANCH ONLY. Do not apply. Do not merge.
--
-- THIS SCRIPT STILL REBUILDS stories.body FROM novel_chapters ROWS. That is the direction the
-- withdrawn migration used, and it is flagged here for review rather than approval:
--
--   sync_novel_to_stories() builds next_body from released_title/released_content and writes it
--   over stories.body. It is not a no-op on the manuscript. Committing this does not authorise
--   running it.
--
-- What the evidence currently says, from read-only production checks:
--
--   Every complete chapter string already occurs inside its manuscript.
--     Echoes of the Skyline   ch1 17,851 chars at position 24;  ch2 17,119 at position 17,905
--     The Gloamspire Covenant ch1 14,567 at position 20;       ch2  3,974 at position 14,631
--     Gate 1 test             ch1    131 at position 22
--
--   Unmatched manuscript length, which a rebuild would replace:
--     Echoes of the Skyline 53 chars (23 before ch1, 30 between chapters)
--     The Gloamspire Covenant 63 chars (19 before ch1, 44 between)
--     Gate 1 test 21 chars (before its chapter)
--
--   Those unmatched characters have the shape of chapter headings and separators. They are not
--   proven to be only that, and nothing has verified that a manuscript holds no other material.
--   stories.body is the manuscript record; novel_chapters rows are structured references to parts
--   of it. See SYNC-MIGRATION-WITHDRAWN.md at main.
--
-- One safeguard in this script is worth keeping regardless of direction: the delete guard below
-- refuses to remove a chapter whose text has been released to a manuscript.

begin;

alter table public.novel_chapters add column released_title text, add column released_content text;

-- Keep everything already in the manuscripts.
update public.novel_chapters set released_title = title, released_content = content;

-- Marks an approved chapter as unapproved the moment its title or text changes, so an edited
-- chapter cannot carry its old approval forward. Releases the previous approved text only on
-- approval, never on edit.
create or replace function public.sv_gate_novel_chapter() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if tg_op = 'UPDATE' then
    if (new.title is distinct from old.title or new.content is distinct from old.content)
       and old.approved_by_gemini is true then
      new.approved_by_gemini := false;
    end if;
    new.released_title := old.released_title;
    new.released_content := old.released_content;
  else
    new.released_title := null;
    new.released_content := null;
  end if;
  if new.approved_by_gemini is true then
    new.released_title := new.title;
    new.released_content := new.content;
  end if;
  return new;
end $$;

create trigger trg_gate_novel_chapter
before insert or update of title, content, approved_by_gemini on public.novel_chapters
for each row execute function public.sv_gate_novel_chapter();

-- WARNING: this rebuilds stories.body. See the header.
create or replace function public.sync_novel_to_stories() returns trigger
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare
  n public.novels%rowtype;
  state_row public.novel_story_sync_state%rowtype;
  next_body text;
  current_body text;
begin
  select * into n from public.novels where novel_id = new.novel_id;
  if not found or n.deleted_at is not null or n.story_id is null then return new; end if;

  select * into state_row from public.novel_story_sync_state
    where novel_id = n.novel_id and story_id = n.story_id;
  if not found then return new; end if;

  select s.body into current_body from public.stories s
    where s.id = state_row.story_id and s.ai_generated = true;
  if not found then return new; end if;

  -- Only touch a manuscript nobody else has changed since the last sync.
  if current_body is distinct from state_row.last_synced_body then return new; end if;

  select string_agg(coalesce(c.released_title,'') || E'\n\n' || c.released_content,
                    E'\n\n* * *\n\n' order by c.chapter_index)
    into next_body
    from public.novel_chapters c
    where c.novel_id = n.novel_id and c.released_content is not null;

  -- Nothing approved yet: never blank a manuscript.
  if next_body is null or next_body is not distinct from current_body then return new; end if;

  update public.stories set body = next_body, updated_at = now()
    where id = state_row.story_id and body is not distinct from state_row.last_synced_body;
  if found then
    update public.novel_story_sync_state set last_synced_body = next_body, synced_at = now()
      where novel_id = n.novel_id;
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_novel_to_stories on public.novel_chapters;
create trigger trg_sync_novel_to_stories
after insert or update of title, content, approved_by_gemini on public.novel_chapters
for each row execute function public.sync_novel_to_stories();

-- Text already released to a manuscript must not be lost by deleting its chapter.
create or replace function public.sv_guard_released_chapter() returns trigger
language plpgsql set search_path to 'pg_catalog','public' as $$
begin
  if old.released_content is not null then
    raise exception 'chapter % has text in a manuscript and cannot be deleted', old.chapter_id;
  end if;
  return old;
end $$;

create trigger trg_guard_released_chapter
before delete on public.novel_chapters
for each row execute function public.sv_guard_released_chapter();

commit;
