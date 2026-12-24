-- Phase 0 record: five functions that existed only in the live database (read 24 Dec 2026).
-- A copy for rebuilding and review. It is not a migration and nothing applies it automatically.
-- Live rights on all five: postgres and service_role only.

CREATE OR REPLACE FUNCTION public.append_story_with_versions(p_story_id bigint, p_title text, p_genre text, p_description text, p_user_id uuid, p_story_plan jsonb, p_versions jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_owner uuid;
  v_version jsonb;
  v_body text;
begin
  if p_story_id is null or p_user_id is null then
    raise exception 'append_story_with_versions: story id and user id are required';
  end if;
  if p_versions is null or jsonb_typeof(p_versions) <> 'array'
     or jsonb_array_length(p_versions) = 0
     or jsonb_array_length(p_versions) > 3 then
    raise exception 'append_story_with_versions: provide one to three versions';
  end if;

  select user_id into v_owner
    from public.stories
   where id = p_story_id
   for update;
  if not found or v_owner is distinct from p_user_id then
    raise exception 'append_story_with_versions: story not found for this owner';
  end if;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    if coalesce(length(trim(v_version->>'body')), 0) = 0 then
      raise exception 'append_story_with_versions: empty body';
    end if;
  end loop;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    insert into public.story_versions
      (story_id, user_id, title, genre, description, body, story_plan)
    values
      (p_story_id, p_user_id,
       coalesce(nullif(v_version->>'title', ''), p_title),
       coalesce(p_genre, 'Other'), coalesce(p_description, ''),
       v_version->>'body', coalesce(p_story_plan, '{}'::jsonb));
  end loop;

  v_body := p_versions->(jsonb_array_length(p_versions)-1)->>'body';
  update public.stories
     set title = coalesce(nullif(p_title, ''), title),
         genre = coalesce(p_genre, genre),
         description = coalesce(p_description, description),
         body = v_body,
         edited_body = v_body,
         story_plan = coalesce(p_story_plan, '{}'::jsonb),
         updated_at = now()
   where id = p_story_id
     and user_id = p_user_id;

  return p_story_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.approve_story_bot_batch(p_batch_id uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare b public.bot_batches%rowtype; w jsonb; v_story bigint;
begin
  select * into b from public.bot_batches where batch_id = p_batch_id for update;
  if not found or b.status is distinct from 'reviewed' or b.working_state->>'stage' is distinct from 'awaiting_approval' then
    raise exception 'batch is not waiting for approval';
  end if;
  w := b.working_state;
  if w->>'story_id' is null then
    v_story := public.save_story_with_versions(w->>'title', w->>'genre', w->>'description', true,
      (w->>'user_id')::uuid, w->'story_plan', w->'versions');
    insert into public.novels(bot_id,title,status,story_id,user_id,genre,planned_chapters,last_batch_id,last_written_at,status_detail)
    values (b.bot_id, w->>'title', 'approved', v_story, (w->>'user_id')::uuid, w->>'genre',
      (w->>'planned_chapters')::int, b.batch_id, now(), 'Approved by owner')
    returning novel_id into b.novel_id;
  else
    v_story := public.append_story_bot_batch(
      p_story_id => (w->>'story_id')::bigint, p_title => w->>'title', p_genre => w->>'genre',
      p_description => w->>'description', p_user_id => (w->>'user_id')::uuid, p_bot_id => b.bot_id,
      p_expected_body => w->>'expected_body', p_story_plan => w->'story_plan', p_versions => w->'versions');
    update public.novels set last_batch_id = b.batch_id, last_written_at = now(), updated_at = now(),
      status = 'approved', status_detail = 'Approved by owner', abandoned = coalesce((w->>'finished')::boolean,false)
      where story_id = v_story and bot_id = b.bot_id returning novel_id into b.novel_id;
  end if;
  update public.bot_batches set status = 'approved', review_state = 'owner_approved', novel_id = b.novel_id,
    chapters_approved = chapters_written, working_state = '{}'::jsonb, finished_at = now()
    where batch_id = p_batch_id;
  return v_story;
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_story_bot_batch(p_batch_id uuid, p_lock_seconds integer DEFAULT 170)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  update public.bot_batches
     set locked_until = now() + make_interval(secs => greatest(60, least(coalesce(p_lock_seconds, 170), 240)))
   where batch_id = p_batch_id
     and (locked_until is null or locked_until < now());
  return found;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.reject_story_bot_batch(p_batch_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  update public.bot_batches set status = 'blocked', review_state = 'owner_rejected',
    blocked_reason = 'Rejected by owner', finished_at = now()
    where batch_id = p_batch_id and status = 'reviewed' and working_state->>'stage' = 'awaiting_approval';
  if not found then raise exception 'batch is not waiting for approval'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.save_story_with_versions(p_title text, p_genre text, p_description text, p_ai_generated boolean, p_user_id uuid, p_story_plan jsonb, p_versions jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_story_id bigint;
  v_version jsonb;
  v_first_body text;
  v_final_body text;
begin
  if p_user_id is null then
    raise exception 'save_story_with_versions: p_user_id is required';
  end if;
  if coalesce(length(trim(p_title)), 0) = 0 then
    raise exception 'save_story_with_versions: title is required';
  end if;
  if p_versions is null or jsonb_typeof(p_versions) <> 'array'
     or jsonb_array_length(p_versions) = 0 then
    raise exception 'save_story_with_versions: no versions provided';
  end if;
  if jsonb_array_length(p_versions) > 3 then
    raise exception 'save_story_with_versions: at most three versions may be provided';
  end if;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    if coalesce(length(trim(v_version->>'body')), 0) = 0 then
      raise exception 'save_story_with_versions: empty body';
    end if;
  end loop;

  v_first_body := p_versions->0->>'body';
  v_final_body := p_versions->(jsonb_array_length(p_versions)-1)->>'body';

  insert into public.stories
    (user_id, title, genre, description, ai_generated, story_plan, body, original_body, edited_body)
  values
    (p_user_id, p_title, coalesce(p_genre, 'Other'), coalesce(p_description, ''),
     coalesce(p_ai_generated, false), coalesce(p_story_plan, '{}'::jsonb),
     v_first_body, v_first_body, v_first_body)
  returning id into v_story_id;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    insert into public.story_versions
      (story_id, user_id, title, genre, description, body, story_plan)
    values
      (v_story_id, p_user_id,
       coalesce(nullif(v_version->>'title', ''), p_title),
       coalesce(p_genre, 'Other'), coalesce(p_description, ''),
       v_version->>'body', coalesce(p_story_plan, '{}'::jsonb));
  end loop;

  update public.stories
     set body = v_final_body,
         edited_body = v_final_body,
         story_plan = coalesce(p_story_plan, '{}'::jsonb),
         updated_at = now()
   where id = v_story_id
     and user_id = p_user_id;

  return v_story_id;
end;
$function$
;
