-- Story series (daily AI chapters), read counts and creator credits.
create table if not exists public.story_series (
  story_id bigint primary key references public.stories(id) on delete cascade,
  summary text not null default '',
  chapters int not null default 1,
  active boolean not null default true,
  last_run timestamptz,
  created_at timestamptz not null default now()
);
alter table public.story_series enable row level security;
grant all on public.story_series to service_role;

create table if not exists public.story_views (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories(id) on delete cascade,
  viewer uuid,
  viewed_at timestamptz not null default now()
);
create index if not exists story_views_story_idx on public.story_views(story_id, viewed_at desc);
alter table public.story_views enable row level security;
drop policy if exists "admin reads views" on public.story_views;
create policy "admin reads views" on public.story_views for select to authenticated using ((select public.is_admin()));
grant select on public.story_views to authenticated;
grant all on public.story_views to service_role;

create or replace function public.sv_log_view(p_story bigint)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from stories where id = p_story and (published or user_id = uid)) then return; end if;
  if uid is not null and exists (select 1 from story_views where story_id = p_story and viewer = uid and viewed_at > now() - interval '30 minutes') then return; end if;
  insert into story_views (story_id, viewer) values (p_story, uid);
end $$;
revoke all on function public.sv_log_view(bigint) from public;
grant execute on function public.sv_log_view(bigint) to anon, authenticated;

create table if not exists public.creator_rewards (
  story_id bigint primary key references public.stories(id) on delete cascade,
  user_id uuid not null,
  credits int not null,
  created_at timestamptz not null default now()
);
alter table public.creator_rewards enable row level security;
drop policy if exists "read own rewards" on public.creator_rewards;
create policy "read own rewards" on public.creator_rewards for select to authenticated using ((select auth.uid()) = user_id or (select public.is_admin()));
grant select on public.creator_rewards to authenticated;
grant all on public.creator_rewards to service_role;

-- 2 AI credits when a person publishes their own story (2,000+ characters), once per story, up to 3 a day.
create or replace function public.sv_reward_creator()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.published and not coalesce(new.ai_generated, false)
     and length(coalesce(new.body, '')) >= 2000
     and not exists (select 1 from creator_rewards where story_id = new.id)
     and (select count(*) from creator_rewards where user_id = new.user_id and created_at > now() - interval '1 day') < 3 then
    insert into creator_rewards (story_id, user_id, credits) values (new.id, new.user_id, 2);
    update wallets set balance = balance + 2, updated_at = now() where user_id = new.user_id;
  end if;
  return new;
end $$;
drop trigger if exists sv_reward_creator on public.stories;
create trigger sv_reward_creator after insert or update of published, body on public.stories
  for each row execute function public.sv_reward_creator();
