-- Atomic full-manuscript snapshot saves.
-- story_plan and story_versions already exist in the live schema.
-- story_versions stores complete snapshots; stories.body is always the latest snapshot.

create or replace function public.save_story_with_versions(
  p_title text,
  p_genre text,
  p_description text,
  p_ai_generated boolean,
  p_user_id uuid,
  p_story_plan jsonb,
  p_versions jsonb
)
returns bigint
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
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
$$;

revoke all on function public.save_story_with_versions(text,text,text,boolean,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_story_with_versions(text,text,text,boolean,uuid,jsonb,jsonb) to service_role;

create or replace function public.append_story_with_versions(
  p_story_id bigint,
  p_title text,
  p_genre text,
  p_description text,
  p_user_id uuid,
  p_story_plan jsonb,
  p_versions jsonb
)
returns bigint
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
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
$$;

revoke all on function public.append_story_with_versions(bigint,text,text,text,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.append_story_with_versions(bigint,text,text,text,uuid,jsonb,jsonb) to service_role;
