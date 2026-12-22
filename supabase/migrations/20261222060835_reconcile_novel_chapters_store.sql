-- Reconcile the committed schema with the already-existing live bot chapter store.
-- Idempotent: preserves existing rows and does not replace the live table.
create table if not exists public.novel_chapters (
  chapter_id uuid primary key default gen_random_uuid(),
  novel_id uuid not null references public.novels(novel_id) on delete restrict,
  chapter_index integer not null,
  title text,
  content text not null,
  word_count integer not null,
  content_hash text not null,
  batch_id uuid,
  approved_by_gemini boolean not null default false,
  created_at timestamptz not null default now(),
  constraint novel_chapters_unique_index unique (novel_id, chapter_index)
);

create index if not exists novel_chapters_novel_idx
  on public.novel_chapters (novel_id, chapter_index);

alter table public.novel_chapters enable row level security;

-- Chapter persistence is service-role-only; do not expose the bot store to client roles.
revoke all on table public.novel_chapters from anon, authenticated;
grant all on table public.novel_chapters to service_role;
