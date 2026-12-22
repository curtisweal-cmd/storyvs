-- StoryVerse bot append-only protection.
-- Review against live schema before applying. This is intentionally a patch file,
-- not an auto-applied migration, because production migration history has drifted.

create or replace function public.append_story_bot_batch(
  p_story_id bigint,
  p_title text,
  p_genre text,
  p_description text,
  p_user_id uuid,
  p_bot_id text,
  p_expected_body text,
  p_story_plan jsonb,
  p_versions jsonb
)
returns bigint
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
declare
  v_owner uuid;
  v_current_body text;
  v_published boolean;
  v_novel_bot text;
  v_previous text;
  v_body text;
  v_version jsonb;
  v_count integer;
begin
  if p_story_id is null or p_user_id is null then
    raise exception 'bot append: story id and user id are required';
  end if;
  if p_bot_id is null or p_bot_id not in ('dark_fantasy', 'contemporary_romance') then
    raise exception 'bot append: unknown bot identity';
  end if;
  if p_versions is null or jsonb_typeof(p_versions) <> 'array' then
    raise exception 'bot append: versions must be an array';
  end if;
  v_count := jsonb_array_length(p_versions);
  if v_count < 1 or v_count > 3 then
    raise exception 'bot append: provide one to three cumulative snapshots';
  end if;

  select s.user_id, coalesce(s.body, ''), coalesce(s.published, false)
    into v_owner, v_current_body, v_published
    from public.stories s
   where s.id = p_story_id
   for update;

  if not found or v_owner is distinct from p_user_id then
    raise exception 'bot append: story not found for this owner';
  end if;
  if v_published then
    raise exception 'bot append: published manuscripts are locked';
  end if;
  if v_current_body is distinct from coalesce(p_expected_body, '') then
    raise exception 'bot append conflict: manuscript changed since the bot read it; no changes applied';
  end if;

  select n.bot_id into v_novel_bot
    from public.novels n
   where n.story_id = p_story_id
     and n.user_id = p_user_id
     and n.deleted_at is null
   order by n.updated_at desc
   limit 1
   for update;

  if not found or v_novel_bot is distinct from p_bot_id then
    raise exception 'bot append denied: this novel belongs to a different bot';
  end if;

  v_previous := v_current_body;
  for v_version in
    select value from jsonb_array_elements(p_versions) as versions(value)
  loop
    v_body := coalesce(v_version->>'body', '');
    if length(trim(v_body)) = 0 then
      raise exception 'bot append: empty snapshot';
    end if;
    if length(v_previous) > 0 then
      if left(v_body, length(v_previous)) is distinct from v_previous
         or substring(v_body from length(v_previous) + 1 for 2) <> E'\n\n'
         or length(v_body) <= length(v_previous) + 2 then
        raise exception 'bot append denied: snapshots must append new chapter text without changing prior manuscript text';
      end if;
    end if;
    v_previous := v_body;
  end loop;

  for v_version in
    select value from jsonb_array_elements(p_versions) as versions(value)
  loop
    insert into public.story_versions
      (story_id, user_id, title, genre, description, body, story_plan)
    values
      (p_story_id, p_user_id,
       coalesce(nullif(v_version->>'title', ''), p_title),
       coalesce(p_genre, 'Other'), coalesce(p_description, ''),
       v_version->>'body', coalesce(p_story_plan, '{}'::jsonb));
  end loop;

  update public.stories
     set title = coalesce(nullif(p_title, ''), title),
         genre = coalesce(p_genre, genre),
         description = coalesce(p_description, description),
         body = v_previous,
         edited_body = v_previous,
         story_plan = coalesce(p_story_plan, '{}'::jsonb),
         updated_at = now()
   where id = p_story_id and user_id = p_user_id;

  return p_story_id;
end;
$function$;

revoke all on function public.append_story_bot_batch(bigint,text,text,text,uuid,text,text,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.append_story_bot_batch(bigint,text,text,text,uuid,text,text,jsonb,jsonb)
  to service_role;

-- Defense in depth for the four archival tables. No public/client policies are created.
alter table public.novel_chapters_backup_pre_review_gating enable row level security;
alter table public.novels_backup_pre_review_gating enable row level security;
alter table public.stories_backup_pre_review_gating enable row level security;
alter table public.story_chapters_backup_pre_review_gating enable row level security;

revoke all privileges on table
  public.novel_chapters_backup_pre_review_gating,
  public.novels_backup_pre_review_gating,
  public.stories_backup_pre_review_gating,
  public.story_chapters_backup_pre_review_gating
from anon, authenticated;
