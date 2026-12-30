-- Two privacy fixes. Safe to run twice. No story is changed.
-- 1. A published story used to give away its whole row: the plan and the first draft too. Now people read only their own
--    rows, and everyone reads published stories through sv_published_stories, which leaves the private parts out.
drop policy if exists "read published or own" on public.stories;
drop policy if exists "Published stories and own drafts are readable" on public.stories;
drop policy if exists "people read their own stories" on public.stories;
create policy "people read their own stories" on public.stories
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.sv_published_stories()
returns table (id bigint, user_id uuid, author_id text, title text, genre text, description text, body text,
  published boolean, ai_generated boolean, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id::bigint, s.user_id, s.author_id::text, s.title::text, s.genre::text, s.description::text,
         coalesce(nullif(s.edited_body, ''), s.body)::text, true, s.ai_generated, s.created_at, s.updated_at
    from public.stories s where s.published order by s.updated_at desc limit 200;
$$;
revoke all on function public.sv_published_stories() from public;
grant execute on function public.sv_published_stories() to anon, authenticated;

-- 2. Deleting an account takes everything that hangs on it. These are the traces that do not, cleared by the server
--    (delete-account) just before. Only the server may call it.
create or replace function public.sv_forget_person(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.admins a where a.user_id = p_user) then raise exception 'The owner''s account cannot be deleted here.'; end if;
  update public.story_views set viewer = null where viewer = p_user;
  update public.ai_spend set function_name = 'story-cover:deleted' where function_name = 'story-cover:' || p_user::text;
end $$;
revoke all on function public.sv_forget_person(uuid) from public, anon, authenticated;
grant execute on function public.sv_forget_person(uuid) to service_role;
notify pgrst, 'reload schema';
