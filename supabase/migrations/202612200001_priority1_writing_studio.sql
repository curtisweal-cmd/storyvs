-- StoryVerse Priority 1: chapter-first Writing Studio persistence.
-- Additive only: existing stories, autosave fields, and current Library data are preserved.
-- Apply through Supabase migrations (or SQL Editor) once.

create table if not exists public.story_chapters (
  id uuid primary key default gen_random_uuid(),
  story_id bigint not null references public.stories(id) on delete cascade,
  chapter_number integer not null check (chapter_number > 0),
  title text not null default '',
  body text not null default '',
  status text not null default 'draft' check (status in ('draft','in_progress','complete')),
  word_count integer not null default 0 check (word_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (story_id, chapter_number)
);

create index if not exists story_chapters_story_order_idx
  on public.story_chapters(story_id, chapter_number);

create table if not exists public.story_sections (
  id uuid primary key default gen_random_uuid(),
  story_id bigint not null references public.stories(id) on delete cascade,
  section_type text not null check (section_type in (
    'story_details','characters','plot','planner','world_building',
    'writing_rules','continuity','ai_instructions'
  )),
  section_key text not null default 'main',
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (story_id, section_type, section_key)
);

create index if not exists story_sections_story_type_idx
  on public.story_sections(story_id, section_type);

create table if not exists public.story_chapter_versions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.story_chapters(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  title text not null default '',
  body text not null default '',
  reason text not null default 'autosave',
  created_at timestamptz not null default now(),
  unique (chapter_id, version_number)
);

create index if not exists story_chapter_versions_recent_idx
  on public.story_chapter_versions(chapter_id, created_at desc);

alter table public.story_chapters enable row level security;
alter table public.story_sections enable row level security;
alter table public.story_chapter_versions enable row level security;

drop policy if exists "Owners manage their story chapters" on public.story_chapters;
create policy "Owners manage their story chapters"
  on public.story_chapters for all to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id and s.user_id = (select auth.uid())))
  with check (exists (select 1 from public.stories s where s.id = story_id and s.user_id = (select auth.uid())));

drop policy if exists "Owners manage their story sections" on public.story_sections;
create policy "Owners manage their story sections"
  on public.story_sections for all to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id and s.user_id = (select auth.uid())))
  with check (exists (select 1 from public.stories s where s.id = story_id and s.user_id = (select auth.uid())));

drop policy if exists "Owners manage their chapter versions" on public.story_chapter_versions;
create policy "Owners manage their chapter versions"
  on public.story_chapter_versions for all to authenticated
  using (exists (
    select 1 from public.story_chapters c
    join public.stories s on s.id = c.story_id
    where c.id = chapter_id and s.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.story_chapters c
    join public.stories s on s.id = c.story_id
    where c.id = chapter_id and s.user_id = (select auth.uid())
  ));

grant select, insert, update, delete on public.story_chapters to authenticated;
grant select, insert, update, delete on public.story_sections to authenticated;
grant select, insert, update, delete on public.story_chapter_versions to authenticated;

-- Keep word counts accurate when chapter content is written or restored.
create or replace function public.sv_update_chapter_word_count()
returns trigger language plpgsql set search_path = public as $
begin
  new.word_count := case
    when length(trim(coalesce(new.body, ''))) = 0 then 0
    else array_length(regexp_split_to_array(trim(new.body), E'\\s+'), 1)
  end;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists sv_chapter_word_count on public.story_chapters;
create trigger sv_chapter_word_count
  before insert or update of body, title, status on public.story_chapters
  for each row execute function public.sv_update_chapter_word_count();
