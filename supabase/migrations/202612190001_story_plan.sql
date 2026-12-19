-- Persist the author's guided story plan alongside each story draft.
alter table public.stories
  add column if not exists story_plan jsonb not null default '{}'::jsonb;

comment on column public.stories.story_plan is
  'Author planning notes: idea, hero, conflict, setting, plot, cast, and chapter outline.';
