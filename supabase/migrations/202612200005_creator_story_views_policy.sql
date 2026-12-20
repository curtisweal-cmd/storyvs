drop policy if exists "Creators can read views for own stories" on public.story_views;
create policy "Creators can read views for own stories" on public.story_views
for select to authenticated
using (
 exists (select 1 from public.stories s where s.id = story_views.story_id and s.user_id = auth.uid())
 or (select public.is_admin())
);
grant select on public.story_views to authenticated;
