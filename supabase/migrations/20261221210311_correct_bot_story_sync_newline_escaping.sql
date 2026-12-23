-- Corrective migration: repair newline escaping in bot-story sync.
-- Baselines only the two verified linked bot stories (IDs 18 and 19).
-- Does not update story, chapter, or novel content.
-- Replaces the existing function; does not recreate the trigger.

-- 1. Insert the two verified baselines only.
--    last_synced_body is copied directly from stories.body.
--    Eligibility requires the actual chapter aggregate to match exactly.

insert into public.novel_story_sync_state (
  novel_id,
  story_id,
  last_synced_body
)
select
  n.novel_id,
  n.story_id,
  s.body
from public.novels n
join public.stories s
  on s.id = n.story_id
where s.id in (18, 19)
  and n.deleted_at is null
  and n.story_id is not null
  and s.ai_generated = true
  and s.author_id = case n.bot_id
    when 'dark_fantasy' then 'Dark Fantasy Bot'
    when 'contemporary_romance' then 'Contemporary Romance Bot'
    else null
  end
  and s.body is not distinct from coalesce((
    select string_agg(
      coalesce(c.title, '') || E'\n\n' || c.content,
      E'\n\n* * *\n\n' order by c.chapter_index
    )
    from public.novel_chapters c
    where c.novel_id = n.novel_id
  ), '')
on conflict do nothing;


-- 2. Fail safely unless exactly the two expected baseline rows exist.
--    This checks that the stored baseline still equals the live story body.
--    It does not change any story content.

do $$
declare
  baseline_count integer;
begin
  select count(*)
  into baseline_count
  from public.novel_story_sync_state state
  join public.stories s
    on s.id = state.story_id
  where state.story_id in (18, 19)
    and state.last_synced_body is not distinct from s.body;

  if baseline_count <> 2 then
    raise exception
      'Corrective migration stopped: expected 2 verified baselines for stories 18 and 19; found %.',
      baseline_count;
  end if;

  if (select count(*) from public.novel_story_sync_state) <> 2 then
    raise exception
      'Corrective migration stopped: expected exactly 2 total sync-state rows.';
  end if;
end;
$$;


-- 3. Replace the existing sync function with corrected real-newline separators.
--    The existing trigger remains in place and is not recreated.
--    Replacing this function does not execute it.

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
    coalesce(c.title, '') || E'\n\n' || c.content,
    E'\n\n* * *\n\n' order by c.chapter_index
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