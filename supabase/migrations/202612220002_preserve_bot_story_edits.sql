-- Supabase migration version 202612220002: preserve bot story edits.
-- Preserve StoryVerse library manuscripts when bot chapters sync.
-- The previous trigger matched stories by title and overwrote body,
-- original_body, and edited_body on every chapter change.
-- This migration only permits automatic sync while the library body still
-- equals the last body written by this sync process. Human edits pause sync.

create table if not exists public.novel_story_sync_state (
  novel_id uuid primary key references public.novels(novel_id) on delete cascade,
  story_id bigint not null references public.stories(id) on delete cascade,
  last_synced_body text not null,
  synced_at timestamptz not null default now(),
  constraint novel_story_sync_state_story_unique unique (story_id)
);

alter table public.novel_story_sync_state enable row level security;
revoke all on public.novel_story_sync_state from public, anon, authenticated;

-- Establish a trusted baseline only for explicit novel.story_id links whose
-- current manuscript exactly matches the current chapter aggregate.
-- Anything that does not match is deliberately left untracked and untouched.
insert into public.novel_story_sync_state (novel_id, story_id, last_synced_body)
select n.novel_id, n.story_id, s.body
from public.novels n
join public.stories s on s.id = n.story_id
where n.deleted_at is null
  and n.story_id is not null
  and s.ai_generated = true
  and s.author_id = case n.bot_id
    when 'dark_fantasy' then 'Dark Fantasy Bot'
    when 'contemporary_romance' then 'Contemporary Romance Bot'
    else null
  end
  and s.body is not distinct from coalesce((
    select string_agg(
      coalesce(c.title, '') || E'\\n\\n' || c.content,
      E'\\n\\n* * *\\n\\n' order by c.chapter_index
    )
    from public.novel_chapters c
    where c.novel_id = n.novel_id
  ), '')
on conflict (novel_id) do nothing;

create or replace function public.sync_novel_to_stories()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public'
as $function$
declare
  n public.novels%rowtype;
  state_row public.novel_story_sync_state%rowtype;
  next_body text;
  current_body text;
begin
  select * into n
  from public.novels
  where novel_id = new.novel_id;

  if not found or n.deleted_at is not null or n.story_id is null then
    return new;
  end if;

  select * into state_row
  from public.novel_story_sync_state
  where novel_id = n.novel_id
    and story_id = n.story_id;

  -- No verified baseline means we must not guess which library story to edit.
  if not found then
    return new;
  end if;

  select s.body into current_body
  from public.stories s
  where s.id = state_row.story_id
    and s.ai_generated = true;

  if not found then
    return new;
  end if;

  -- A body that differs from our last sync is treated as a human edit.
  -- Leave it intact; do not replace it or its original/edited snapshots.
  if current_body is distinct from state_row.last_synced_body then
    return new;
  end if;

  select coalesce(string_agg(
    coalesce(c.title, '') || E'\\n\\n' || c.content,
    E'\\n\\n* * *\\n\\n' order by c.chapter_index
  ), '')
  into next_body
  from public.novel_chapters c
  where c.novel_id = n.novel_id;

  update public.stories
  set body = next_body,
      updated_at = now()
  where id = state_row.story_id
    and body is not distinct from state_row.last_synced_body;

  if found then
    update public.novel_story_sync_state
    set last_synced_body = next_body,
        synced_at = now()
    where novel_id = n.novel_id;
  end if;

  return new;
end;
$function$;

revoke all on function public.sync_novel_to_stories() from public, anon, authenticated;
