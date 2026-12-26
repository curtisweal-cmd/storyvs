-- The free bots together ("free_team") as a third bot with its own books. Safe to run twice. It changes no story.
insert into public.bot_config (bot_id, display_name, genre, persona_prompt)
values ('free_team', 'Free Bots', 'fantasy', 'Seven free bots take turns writing the chapters of one book. The paid bots check every chapter.')
on conflict (bot_id) do nothing;

do $do$
declare def text := pg_get_functiondef('public.append_story_bot_batch(bigint,text,text,text,uuid,text,text,jsonb,jsonb)'::regprocedure);
begin
  if def not like '%free_team%' then
    def := replace(def, $q$('dark_fantasy','contemporary_romance')$q$, $q$('dark_fantasy','contemporary_romance','free_team')$q$);
    if def not like '%free_team%' then raise exception 'The list of bots was not found in append_story_bot_batch.'; end if;
    execute def;
  end if;
end $do$;

select 'free team ready' as done;
