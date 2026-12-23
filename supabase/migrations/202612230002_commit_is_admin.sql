-- Commit live is_admin(). Body VERBATIM from live.
-- Read by five RLS policies. Preserve search_path TO '' exactly.
-- Permissions match live: authenticated only, no anon, no PUBLIC.

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.admins where user_id = (select auth.uid())
  )
$function$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
