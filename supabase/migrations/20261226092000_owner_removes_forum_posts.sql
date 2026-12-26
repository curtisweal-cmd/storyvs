-- The owner can remove anyone's forum post or comment. Delete only: nobody can edit another person's words.
create policy "admin delete any collaboration post" on public.collaboration_posts for delete to authenticated using ((select public.is_admin()));
create policy "admin delete any collaboration comment" on public.collaboration_comments for delete to authenticated using ((select public.is_admin()));
