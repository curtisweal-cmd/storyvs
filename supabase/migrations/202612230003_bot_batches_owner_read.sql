-- Lets the signed-in owner read their own bot batches in the Approvals screen.
-- Read only: no insert, update or delete, and nothing for anon.
-- Not applied by a merge. The owner runs it in the Supabase SQL editor.
grant select on table public.bot_batches to authenticated;

drop policy if exists bot_batches_owner_read on public.bot_batches;
create policy bot_batches_owner_read on public.bot_batches
for select to authenticated
using (working_state ->> 'user_id' = (select auth.uid())::text);
