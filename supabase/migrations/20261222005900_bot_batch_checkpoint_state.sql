alter table public.bot_batches
  add column if not exists working_state jsonb not null default '{}'::jsonb,
  add column if not exists locked_until timestamptz;

create or replace function public.claim_story_bot_batch(
  p_batch_id uuid,
  p_lock_seconds integer default 170
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.bot_batches
     set locked_until = now() + make_interval(secs => greatest(60, least(coalesce(p_lock_seconds, 170), 240)))
   where batch_id = p_batch_id
     and (locked_until is null or locked_until < now());
  return found;
end;
$$;

revoke all on function public.claim_story_bot_batch(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_story_bot_batch(uuid, integer) to service_role;
