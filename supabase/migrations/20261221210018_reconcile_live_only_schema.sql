-- Reconcile live-only schema into version control.
--
-- Four objects exist in the hosted StoryVerse project but were committed nowhere.
-- A rebuild from migrations therefore cannot produce the schema the running code
-- expects, and 20261221210021_preserve_bot_story_edits.sql cannot apply to it.
-- This migration brings the repository up to the live shape. Additive only: no
-- column is dropped, no row is rewritten, no existing policy is replaced.
--
-- Types and nullability below are the confirmed live shapes, not guesses.

-- ------------------------------------------------ bot identity on novels
-- 002 matches novel.bot_id against 'dark_fantasy' / 'contemporary_romance'.
-- Namespaced, not display strings: the display strings live on stories.author_id.
alter table public.novels
  add column if not exists bot_id text;

alter table public.novels
  add column if not exists deleted_at timestamptz;

comment on column public.novels.bot_id is
  'Which bot owns this novel: dark_fantasy or contemporary_romance. Namespaced, unlike stories.author_id which holds the display string.';
comment on column public.novels.deleted_at is
  'Soft delete. A novel with deleted_at set is excluded from sync and continuation, never hard deleted.';

-- ------------------------------------------------- display author on stories
-- 002 matches s.author_id against 'Dark Fantasy Bot' / 'Contemporary Romance Bot'.
-- Distinct from stories.author, which the Writing Studio writes freely.
alter table public.stories
  add column if not exists author_id text;

comment on column public.stories.author_id is
  'Machine-readable author identity for bot-published stories. Distinct from stories.author, which is a display name a human may edit.';

-- ------------------------------------------------------------- chapters
-- The bot chapter table. story_chapters is the Writing Studio's table; this is
-- the separate table the novels pipeline writes.
create table if not exists public.novel_chapters (
  chapter_id         uuid primary key default gen_random_uuid(),
  novel_id           uuid not null references public.novels(novel_id) on delete restrict,
  chapter_index      integer not null,
  title              text,
  content            text not null,
  word_count         integer not null,
  content_hash       text not null,
  batch_id           uuid,
  approved_by_gemini boolean not null default false,
  created_at         timestamptz not null default now(),
  constraint novel_chapters_novel_index_unique unique (novel_id, chapter_index)
);

create index if not exists novel_chapters_novel_idx
  on public.novel_chapters (novel_id, chapter_index);

comment on column public.novel_chapters.chapter_index is
  'Position within the novel. Unique per novel: a retried batch cannot write a second chapter 3.';
comment on column public.novel_chapters.content_hash is
  'Hash of the chapter body, used to detect an unchanged rewrite so a no-op edit is not charged or archived.';
comment on column public.novel_chapters.approved_by_gemini is
  'True only when the Gemini review pass approved this chapter.';

alter table public.novel_chapters enable row level security;
revoke all on public.novel_chapters from anon, public, authenticated;
grant all on public.novel_chapters to service_role;

-- novel_story_sync_state is deliberately NOT created here. Migration 002 owns it.
