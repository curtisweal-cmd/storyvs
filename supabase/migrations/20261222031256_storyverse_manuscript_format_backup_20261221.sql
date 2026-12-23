-- Verified pre-change backup for the StoryVerse manuscript-format work.
-- This migration was applied to the live project before any application changes.
-- The snapshots are private, RLS-protected, and intentionally do not alter source tables.

create table public.storyverse_manuscript_format_backup_20261221_stories as
select * from public.stories;

create table public.storyverse_manuscript_format_backup_20261221_story_versions as
select * from public.story_versions;

alter table public.storyverse_manuscript_format_backup_20261221_stories enable row level security;
alter table public.storyverse_manuscript_format_backup_20261221_story_versions enable row level security;

revoke all on public.storyverse_manuscript_format_backup_20261221_stories from public, anon, authenticated;
revoke all on public.storyverse_manuscript_format_backup_20261221_story_versions from public, anon, authenticated;
grant all on public.storyverse_manuscript_format_backup_20261221_stories to service_role;
grant all on public.storyverse_manuscript_format_backup_20261221_story_versions to service_role;
