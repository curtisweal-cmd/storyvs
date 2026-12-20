-- StoryVerse collaboration forums, project notes and discussion comments.
create table if not exists public.collaboration_forums (
 id bigint generated always as identity primary key,
 slug text not null unique,
 title text not null,
 description text not null default '',
 created_at timestamptz not null default now()
);
create table if not exists public.collaboration_posts (
 id bigint generated always as identity primary key,
 forum_id bigint not null references public.collaboration_forums(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 author text not null default 'A creator',
 post_type text not null default 'discussion' check (post_type in ('discussion','note')),
 title text not null,
 body text not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint collaboration_posts_title_nonempty check (length(btrim(title)) between 1 and 140),
 constraint collaboration_posts_body_nonempty check (length(btrim(body)) between 1 and 12000)
);
create table if not exists public.collaboration_comments (
 id bigint generated always as identity primary key,
 post_id bigint not null references public.collaboration_posts(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 author text not null default 'A creator',
 body text not null,
 created_at timestamptz not null default now(),
 constraint collaboration_comments_body_nonempty check (length(btrim(body)) between 1 and 4000)
);
create index if not exists collaboration_posts_forum_created_idx on public.collaboration_posts(forum_id, created_at desc);
create index if not exists collaboration_comments_post_created_idx on public.collaboration_comments(post_id, created_at asc);
alter table public.collaboration_forums enable row level security;
alter table public.collaboration_posts enable row level security;
alter table public.collaboration_comments enable row level security;
drop policy if exists "Collaboration forums are publicly readable" on public.collaboration_forums;
create policy "Collaboration forums are publicly readable" on public.collaboration_forums for select to anon, authenticated using (true);
drop policy if exists "Collaboration posts are publicly readable" on public.collaboration_posts;
create policy "Collaboration posts are publicly readable" on public.collaboration_posts for select to anon, authenticated using (true);
drop policy if exists "Signed-in creators can create collaboration posts" on public.collaboration_posts;
create policy "Signed-in creators can create collaboration posts" on public.collaboration_posts for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Creators can edit own collaboration posts" on public.collaboration_posts;
create policy "Creators can edit own collaboration posts" on public.collaboration_posts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Creators can delete own collaboration posts" on public.collaboration_posts;
create policy "Creators can delete own collaboration posts" on public.collaboration_posts for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "Collaboration comments are publicly readable" on public.collaboration_comments;
create policy "Collaboration comments are publicly readable" on public.collaboration_comments for select to anon, authenticated using (true);
drop policy if exists "Signed-in creators can comment" on public.collaboration_comments;
create policy "Signed-in creators can comment" on public.collaboration_comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Creators can delete own collaboration comments" on public.collaboration_comments;
create policy "Creators can delete own collaboration comments" on public.collaboration_comments for delete to authenticated using (auth.uid() = user_id);
grant select on public.collaboration_forums, public.collaboration_posts, public.collaboration_comments to anon, authenticated;
grant insert, update, delete on public.collaboration_posts to authenticated;
grant insert, delete on public.collaboration_comments to authenticated;
grant usage, select on all sequences in schema public to authenticated;
insert into public.collaboration_forums (slug,title,description) values
 ('story-ideas','Story Ideas','Share premises, plot twists, and story prompts.'),
 ('character-workshop','Character Workshop','Build memorable heroes, villains, and supporting casts.'),
 ('worldbuilding','Worldbuilding','Develop settings, maps, cultures, and lore.'),
 ('art-and-covers','Art & Covers','Find artists and collaborate on visual projects.'),
 ('co-writing','Co-writing Projects','Find writing partners and plan shared projects.')
on conflict (slug) do update set title=excluded.title, description=excluded.description;
