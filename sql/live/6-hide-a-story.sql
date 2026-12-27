-- The owner can take someone else's published story out of the Library. Safe to run twice. It changes no story by itself.
-- It hides only. It never shows, edits, publishes or deletes a story, and a private story gives the same answer as no story at all.
create or replace function public.admin_hide_story(p_story_id bigint)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  update public.stories set published = false where id = p_story_id and published;
  return found;
end;
$function$;
revoke all on function public.admin_hide_story(bigint) from public, anon;
grant execute on function public.admin_hide_story(bigint) to authenticated;
notify pgrst, 'reload schema';

select 'hide button ready' as done;
