-- Keep one protected first draft and one replaceable customer-facing edit.
-- Existing stories are safely backfilled without changing their current text.
alter table public.stories
  add column if not exists original_body text,
  add column if not exists edited_body text;

update public.stories
set original_body = coalesce(original_body, body, ''),
    edited_body = coalesce(edited_body, body, '')
where original_body is null or edited_body is null;

alter table public.stories
  alter column original_body set default '',
  alter column edited_body set default '';

-- Keep the legacy body column aligned with the current edited version for
-- compatibility with older StoryVerse clients and public story readers.
create or replace function public.sv_sync_story_versions()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.original_body := coalesce(nullif(new.original_body, ''), new.body, '');
    new.edited_body := coalesce(nullif(new.edited_body, ''), new.body, '');
    new.body := new.edited_body;
  else
    if new.edited_body is distinct from old.edited_body then
      new.body := coalesce(new.edited_body, '');
    elsif new.body is distinct from old.body then
      new.edited_body := coalesce(new.body, '');
    end if;
    if new.original_body is null then
      new.original_body := coalesce(old.original_body, old.body, '');
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists sv_sync_story_versions on public.stories;
create trigger sv_sync_story_versions
before insert or update on public.stories
for each row execute function public.sv_sync_story_versions();
