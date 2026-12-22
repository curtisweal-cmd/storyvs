-- StoryVerse: freeze each novel's genre when its first chapter exists.
-- Prepared from the live schema on 2026-12-22. NOT APPLIED to production.
-- Do not convert to an auto-applied migration until the 40-entry live migration
-- history has been reconciled with the repository migration files.
--
-- Existing genre values are never changed. Existing novels with chapters are
-- locked using their earliest chapter timestamp. A new book gets a new novels
-- row and may choose a different genre.

begin;

alter table public.novels
  add column if not exists genre_locked_at timestamptz,
  add column if not exists genre_locked_by text;

comment on column public.novels.genre_locked_at is
  'Timestamp of the first chapter that froze this novel genre. A locked novel cannot change genre.';
comment on column public.novels.genre_locked_by is
  'Bot identity that owned the novel when its genre was frozen.';

-- Preserve every existing genre. Lock every existing novel that already has
-- at least one chapter; do not retroactively reassign genre values.
update public.novels n
   set genre_locked_at = coalesce(n.genre_locked_at, first_chapter.created_at),
       genre_locked_by = coalesce(n.genre_locked_by, n.bot_id)
  from (
    select novel_id, min(created_at) as created_at
      from public.novel_chapters
     group by novel_id
  ) as first_chapter
 where n.novel_id = first_chapter.novel_id
   and (n.genre_locked_at is null or n.genre_locked_by is null);

create or replace function public.sv_enforce_locked_novel_genre()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
begin
  if old.genre_locked_at is not null then
    if new.genre is distinct from old.genre then
      raise exception
        'Novel % has its genre locked to "%"; choose a new book to change genre',
        old.novel_id, old.genre;
    end if;

    -- A later update must not silently remove or rewrite the original lock.
    new.genre_locked_at := old.genre_locked_at;
    new.genre_locked_by := coalesce(old.genre_locked_by, new.genre_locked_by);
  end if;

  return new;
end;
$function$;

drop trigger if exists trg_sv_enforce_locked_novel_genre on public.novels;
create trigger trg_sv_enforce_locked_novel_genre
before update of genre, genre_locked_at, genre_locked_by
on public.novels
for each row
execute function public.sv_enforce_locked_novel_genre();

create or replace function public.sv_lock_novel_genre_after_first_chapter()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $function$
begin
  update public.novels
     set genre_locked_at = coalesce(genre_locked_at, new.created_at),
         genre_locked_by = coalesce(genre_locked_by, bot_id)
   where novel_id = new.novel_id;

  return new;
end;
$function$;

drop trigger if exists trg_sv_lock_novel_genre_after_first_chapter on public.novel_chapters;
create trigger trg_sv_lock_novel_genre_after_first_chapter
after insert on public.novel_chapters
for each row
execute function public.sv_lock_novel_genre_after_first_chapter();

commit;

-- Read-only verification after a separately approved application:
-- select n.novel_id, n.bot_id, n.title, n.genre, n.genre_locked_at,
--        n.genre_locked_by, count(c.chapter_id) as chapter_count
--   from public.novels n
--   left join public.novel_chapters c on c.novel_id = n.novel_id
--  where n.deleted_at is null
--  group by n.novel_id
--  order by n.created_at;
--
-- Negative-path test in a disposable development database:
-- update public.novels set genre = 'should-fail'
--  where genre_locked_at is not null;
-- Expected: the trigger raises an exception and changes no row.
