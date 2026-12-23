-- Commit live sv_log_view(). Body VERBATIM from live.
-- KNOWN ISSUE: anon dedup skipped when uid is null — unbounded anon writes.
-- Fix tracked separately; commits CURRENT BEHAVIOR so repo matches live.

create or replace function public.sv_log_view(p_story bigint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  uid uuid := auth.uid();
begin
  if not exists (
    select 1 from stories
    where id = p_story and (published or user_id = uid)
  ) then
    return;
  end if;
  if uid is not null and exists (
    select 1 from story_views
    where story_id = p_story and viewer = uid
      and viewed_at > now() - interval '30 minutes'
  ) then
    return;
  end if;
  insert into story_views (story_id, viewer) values (p_story, uid);
end
$function$;

revoke execute on function public.sv_log_view(bigint) from public;
grant execute on function public.sv_log_view(bigint) to anon, authenticated;
