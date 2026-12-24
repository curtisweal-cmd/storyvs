-- Record of database code that was already live but had never been committed: the spare copy of the bots' writing.
-- Read from the live database on 24 Dec 2026. It changes nothing there and does not need to be run on it.

create or replace function public.sv_capture_bot_writing(p_batch text, p_bot text, p_state jsonb)
 returns void
 language sql
 set search_path to 'public'
as $function$
  insert into bot_writing_store (batch_id, bot_id, story_title, chapter_number, chapter_title, kind, body)
  select p_batch, p_bot, p_state->>'title', (c->>'number')::int, c->>'title', 'passed_review', c->>'body'
  from jsonb_array_elements(case when jsonb_typeof(p_state->'written')='array' then p_state->'written' else '[]'::jsonb end) c
  where coalesce(c->>'body','') <> ''
  union all
  select p_batch, p_bot, p_state->>'title',
    (p_state->>'start_number')::int + case when jsonb_typeof(p_state->'written')='array' then jsonb_array_length(p_state->'written') else 0 end,
    null, 'unapproved_draft', p_state->>'draft'
  where coalesce(p_state->>'draft','') <> ''
  on conflict (batch_id, kind, body_hash) do nothing;
$function$;
revoke all on function public.sv_capture_bot_writing(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.sv_capture_bot_writing(text, text, jsonb) to service_role;

create or replace function public.sv_capture_bot_writing_trigger()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  begin
    perform sv_capture_bot_writing(new.batch_id::text, new.bot_id::text, new.working_state::jsonb);
  exception when others then
    raise warning 'bot writing capture failed: %', sqlerrm;
  end;
  return new;
end $function$;

drop trigger if exists sv_capture_bot_writing on public.bot_batches;
create trigger sv_capture_bot_writing after insert or update of working_state on public.bot_batches
  for each row execute function public.sv_capture_bot_writing_trigger();
