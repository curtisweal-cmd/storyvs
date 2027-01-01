-- Admin-only story templates. Safe to run twice. It changes no existing story.
-- Only the owner (public.is_admin()) can read the list or start a story from one.
create table if not exists public.story_template (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  subtitle text not null default '' check (char_length(subtitle) <= 200),
  genre text not null default 'Other' check (char_length(genre) <= 60),
  arcs jsonb not null default '[]'::jsonb,
  world_rules jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  admin_only boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.story_template enable row level security;
drop policy if exists "admin reads story templates" on public.story_template;
create policy "admin reads story templates" on public.story_template
  for select to authenticated using ((select public.is_admin()));
revoke all on public.story_template from public, anon;
grant select on public.story_template to authenticated;

insert into public.story_template (title, subtitle, genre, arcs, world_rules, sort_order)
select 'To Hell With Being a Hero', '100-Hour Framework', 'Fantasy', $j$[
 {"n":1,"hours":"1-10","title":"The Missing Brother","what":"Introduces the hierarchy, hero rankings, rival factions, governing authority, and the consequences of impersonating a champion.","hook":"The System reveals his brother's last mission was deliberately erased from official records."},
 {"n":2,"hours":"11-20","title":"The False Hero's Trial","what":"Unfamiliar behaviour and weaker abilities attract suspicion. A rival demands proof of his brother's powers. He trains and wins through intelligence.","hook":"After defeating a powerful rival, he learns someone close to his brother helped arrange the disappearance."},
 {"n":3,"hours":"21-30","title":"The Forbidden Mission","what":"A clue leads into restricted territory. His brother was investigating something the rulers wanted concealed. He must break a law and ally with his brother's enemies.","hook":"Evidence connects the disappearance to a larger conspiracy inside the governing order."},
 {"n":4,"hours":"31-40","title":"The War of the Broken Territory","what":"A city faces invasion. His brother's reputation makes him responsible for its defence. He must command warriors who distrust him.","hook":"After saving the territory, he learns the invasion was engineered to eliminate his brother."},
 {"n":5,"hours":"41-50","title":"The Betrayal Among Heroes","what":"Victory draws him into the politics of the most powerful heroes. Respected leaders may be responsible for his brother's fate.","hook":"A powerful antagonist publicly exposes evidence that he is not the hero everyone believes."},
 {"n":6,"hours":"51-60","title":"The Hero Without a Name","what":"Exposed or framed, he is stripped of rank and becomes an outlaw. Beyond the hierarchy, a faction shows him how unfair the power structures are.","hook":"A hidden message suggests his brother may still be alive."},
 {"n":7,"hours":"61-70","title":"The Rise of a New Champion","what":"He gathers loyal warriors and builds a base of power, reclaiming his place through real accomplishment rather than impersonation.","hook":"His growing influence attracts a superior authority who sees him as a threat to the established order."},
 {"n":8,"hours":"71-80","title":"The War Beyond the Realm","what":"An interdimensional force threatens the realm. He must unite rival territories and former enemies.","hook":"A revelation connects his brother's fate to the power controlling the world's heroes."},
 {"n":9,"hours":"81-90","title":"The Truth Behind the Twin","what":"He learns what happened: imprisonment, transformation, secret resistance, or death after discovering the world's greatest secret.","hook":"He must choose between his brother's original mission and his own path."},
 {"n":10,"hours":"91-100","title":"The Hero Who Earned His Name","what":"He confronts the forces behind his brother's fate. Victory comes from who he has become, not from the System.","hook":"The central conflict resolves while an unresolved mystery builds future anticipation."}
]$j$::jsonb, $j$[
 "The identity swap remains consequential even after exposure.",
 "Every power-up is earned through quests, training, sacrifice or established law, never a convenient revelation.",
 "Every arc expands the world from survival into institutions, territories and faction politics.",
 "Ascension changes his position and the world must react.",
 "Each revelation answers one question and opens another.",
 "He outgrows the borrowed name."
]$j$::jsonb, 1
where not exists (select 1 from public.story_template where title = 'To Hell With Being a Hero');

insert into public.story_template (title, subtitle, genre, arcs, world_rules, sort_order)
select 'Infinite Evolution: Rise of the Mutant', 'Hybrid-species worldbuilding', 'Fantasy', $j$[
 {"n":1,"hours":"","title":"Two natures, one host","what":"Decide what triggers each nature, what it controls, what using it costs, and how practice changes it.","hook":"No known category fits the hybrid."},
 {"n":2,"hours":"","title":"Control has a limit","what":"Establish which actions need agreement and which one side can take alone. A side that cannot speak can still refuse.","hook":"An early victory changes the terms of the next disagreement."},
 {"n":3,"hours":"","title":"The hybrid must matter","what":"Mixed nature creates abilities, needs, limits and conflicts a single-species character would not have.","hook":"A new ability cannot solve every problem."},
 {"n":4,"hours":"","title":"Factions and social danger","what":"Factions want to fear, recruit, study, exploit or hunt. Being hybrid shapes safety, status, freedom and the ability to pass.","hook":"No faction is one undifferentiated villain."},
 {"n":5,"hours":"","title":"A reason to keep evolving","what":"Survival is a strong beginning, but the hybrid needs a goal and a choice: survival, growth, choice.","hook":"The hybrid's existence reveals a weakness, secret or injustice in the order that separates the species."}
]$j$::jsonb, $j$[
 "The hybrid challenges a rule people live by.",
 "Species have distinct traits.",
 "The world has a hierarchy.",
 "The hybrid is unprecedented.",
 "Every ability has a boundary.",
 "Evolution follows a pattern.",
 "Different traits may develop unevenly.",
 "The hybrid's identity can be concealed or detected.",
 "Factions want different things.",
 "Power changes relationships and status.",
 "The existing order has a human cost.",
 "The protagonist's choices matter."
]$j$::jsonb, 2
where not exists (select 1 from public.story_template where title = 'Infinite Evolution: Rise of the Mutant');

create or replace function public.admin_list_story_templates()
returns table (id uuid, title text, subtitle text, genre text, arcs jsonb, world_rules jsonb)
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  return query
    select t.id, t.title, t.subtitle, t.genre, t.arcs, t.world_rules
    from public.story_template t
    order by t.sort_order, t.created_at;
end;
$function$;
revoke all on function public.admin_list_story_templates() from public, anon;
grant execute on function public.admin_list_story_templates() to authenticated;

-- Copies the template's genre and arcs into a new private story's plan. It is a starting point, not a live link.
create or replace function public.admin_seed_story_from_template(p_template_id uuid)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  t public.story_template%rowtype;
  new_id text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  select * into t from public.story_template where id = p_template_id;
  if not found then
    raise exception 'Template not found';
  end if;
  insert into public.stories (user_id, title, genre, description, published, story_plan)
  values (
    auth.uid(), t.title, t.genre, t.subtitle, false,
    jsonb_build_object('template', t.title, 'genre', t.genre, 'arcs', t.arcs, 'world_rules', t.world_rules,
      -- The same words in the boxes the Writing page shows: Plot, and what must stay true.
      'plot', (select string_agg(
          (a.n) || '. ' || (a.arc->>'title') || case when coalesce(a.arc->>'hours', '') <> '' then ' (hours ' || (a.arc->>'hours') || ')' else '' end
          || E'\n' || (a.arc->>'what') || E'\nEnds on: ' || (a.arc->>'hook'), E'\n\n' order by a.n)
        from jsonb_array_elements(t.arcs) with ordinality as a(arc, n)),
      'points', (select string_agg('- ' || r.rule, E'\n' order by r.n) from jsonb_array_elements_text(t.world_rules) with ordinality as r(rule, n)))
  )
  returning id::text into new_id;
  return new_id;
end;
$function$;
revoke all on function public.admin_seed_story_from_template(uuid) from public, anon;
grant execute on function public.admin_seed_story_from_template(uuid) to authenticated;
notify pgrst, 'reload schema';
