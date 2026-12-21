-- Preserve author edits when an approved bot story is published.
--
-- The original review-gating migration assigned the assembled chapter text to
-- both stories.body and stories.edited_body. The Writing Studio reads
-- edited_body first, so that assignment could replace a human-edited manuscript
-- at publication time.
--
-- Keep the assembled chapter text as the published/base body, but do not touch
-- edited_body. This is a follow-up migration so databases that already applied
-- the original review-gating migration receive the correction.

create or replace function public.sv_publish_story_if_approved(p_story_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  gate jsonb;
  assembled text;
begin
  gate := public.sv_story_publish_gate(p_story_id);

  if not (gate->>'publishable')::boolean then
    return jsonb_build_object('published', false, 'gate', gate);
  end if;

  select string_agg(body, E'\\n\\n' order by chapter_number)
    into assembled
  from public.story_chapters
  where story_id = p_story_id;

  update public.stories
     set published = true,
         body = assembled
   where id = p_story_id;

  return jsonb_build_object('published', true, 'gate', gate);
end $$;

revoke all on function public.sv_publish_story_if_approved(bigint) from public, anon, authenticated;
grant execute on function public.sv_publish_story_if_approved(bigint) to service_role;
