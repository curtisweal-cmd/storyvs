-- Persistent, owner-scoped manuscript history. Keep only the newest three snapshots per story.
create table if not exists public.story_versions (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled',
  genre text not null default 'Other',
  description text not null default '',
  body text not null default '',
  story_plan jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists story_versions_owner_recent_idx
  on public.story_versions (user_id, story_id, created_at desc, id desc);

alter table public.story_versions enable row level security;
revoke all on public.story_versions from anon, public;
revoke all on public.story_versions from authenticated;
grant select, insert on public.story_versions to authenticated;
grant all on public.story_versions to service_role;

drop policy if exists "Authors read their story versions" on public.story_versions;
create policy "Authors read their story versions"
  on public.story_versions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Authors create their story versions" on public.story_versions;
create policy "Authors create their story versions"
  on public.story_versions for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.stories s
      where s.id = story_id and s.user_id = (select auth.uid())
    )
  );

-- Serialize snapshots per story and prune old history without exposing a delete RPC.
create or replace function public.sv_keep_three_story_versions()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform 1
  from public.stories s
  where s.id = new.story_id and s.user_id = new.user_id
  for update;

  if not found then
    raise exception 'Story version owner does not match story owner';
  end if;

  delete from public.story_versions v
  where v.story_id = new.story_id
    and v.id not in (
      select keep.id
      from public.story_versions keep
      where keep.story_id = new.story_id
      order by keep.created_at desc, keep.id desc
      limit 3
    );
  return new;
end;
$$;

revoke all on function public.sv_keep_three_story_versions() from public, anon, authenticated;
drop trigger if exists sv_keep_three_story_versions on public.story_versions;
create trigger sv_keep_three_story_versions
after insert on public.story_versions
for each row execute function public.sv_keep_three_story_versions();
