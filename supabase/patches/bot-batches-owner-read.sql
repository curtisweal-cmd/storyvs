-- StoryVerse owner-only approval queue read access.
-- PREPARED ONLY. Do not apply to production until migration history is reconciled
-- and the approval screen has passed review.
--
-- bot_batches has RLS enabled and no client SELECT grant/policy. This adds only
-- authenticated SELECT, constrained to rows whose held working_state.user_id
-- matches the caller. The Edge Function still independently verifies ownership
-- before approve/reject decisions. No client write privileges are granted.

begin;

grant select on table public.bot_batches to authenticated;

drop policy if exists bot_batches_owner_read on public.bot_batches;

create policy bot_batches_owner_read
on public.bot_batches
for select
to authenticated
using (
  nullif(working_state ->> 'user_id', '') is not null
  and working_state ->> 'user_id' = (select auth.uid())::text
);

commit;

-- Read-only verification after separately approved application:
-- select policyname, roles, cmd, qual
-- from pg_policies
-- where schemaname = 'public' and tablename = 'bot_batches';
--
-- Confirm an authenticated owner can read only their own held/rejected rows.
-- Confirm a second authenticated account and anon receive zero rows.
-- Confirm authenticated still has no INSERT, UPDATE or DELETE grant.
