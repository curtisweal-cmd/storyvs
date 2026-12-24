-- StoryVerse phase 2: free Plus that only you can give, full credit history, and a record of who
-- published, hid or deleted a story. This one file replaces free-plus-live-update.sql.
-- Paste all of this into the Supabase SQL Editor and press Run. It is safe to run twice.
-- It is separate from the Recovery bin file, and either one can go first.
begin;
-- Free beta Plus can only be given, or taken away, by an admin.
--
-- Before this, any signed-in account could turn it on for itself by calling sv_activate_beta_plus().
-- Free Plus also no longer carries an end date: the server never stopped it at the end of the month,
-- but the app stopped showing it.

create or replace function public.admin_set_beta_plus(p_user_id uuid, p_on boolean)
returns text
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_row public.storyverse_subscriptions%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_user_id is null or p_on is null then
    raise exception 'Choose an account, and whether Plus is on or off';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'User account not found';
  end if;

  select * into v_row from public.storyverse_subscriptions where user_id = p_user_id for update;

  -- A paid membership belongs to Stripe. Never write over one that is running or owing.
  if v_row.stripe_subscription_id is not null
     and v_row.status not in ('beta', 'inactive', 'canceled', 'incomplete_expired') then
    raise exception 'This account has a paid Plus membership. Change it in Stripe.';
  end if;

  if p_on then
    -- The allowance is counted by calendar month, in sv_spend_plus_credit.
    insert into public.storyverse_subscriptions
      (user_id, status, current_period_start, current_period_end, cancel_at_period_end, updated_at)
    values (p_user_id, 'beta', date_trunc('month', now()), null, false, now())
    on conflict (user_id) do update set
      status = 'beta',
      stripe_subscription_id = null,
      stripe_price_id = null,
      current_period_start = excluded.current_period_start,
      current_period_end = null,
      cancel_at_period_end = false,
      updated_at = now();
    return 'beta';
  end if;

  -- What was used this month stays counted, so giving Plus again does not refill it.
  update public.storyverse_subscriptions
     set status = 'inactive', current_period_start = null, current_period_end = null, updated_at = now()
   where user_id = p_user_id and status = 'beta';
  return 'inactive';
end;
$$;
revoke all on function public.admin_set_beta_plus(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.admin_set_beta_plus(uuid, boolean) to authenticated;

-- Close the open door.
drop function if exists public.sv_activate_beta_plus();

-- Accounts that already have free Plus keep it.
update public.storyverse_subscriptions
   set current_period_end = null, updated_at = now()
 where status = 'beta' and current_period_end is not null;

-- A full credit history, and a record of who published, hid or deleted each story.
--
-- Credit history: coin_transactions used to hold only what an admin gave. Every function that changes a
-- balance now writes its line in the same transaction, so the balance and the history cannot disagree.
-- People can read their own lines. Nothing is made up for the time before this ran.

alter table public.coin_transactions alter column actor_id drop not null;  -- null: nobody did it by hand
alter table public.coin_transactions add column if not exists kind text not null default 'admin';
alter table public.coin_transactions drop constraint if exists coin_transactions_kind_check;
alter table public.coin_transactions add constraint coin_transactions_kind_check
  check (kind in ('admin', 'signup', 'purchase', 'ai', 'refund', 'reward'));
create index if not exists coin_transactions_user_idx on public.coin_transactions (user_id, id desc);
drop policy if exists "read own coin transactions" on public.coin_transactions;
create policy "read own coin transactions" on public.coin_transactions
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.sv_new_wallet()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.wallets (user_id, balance) values (new.id, 5) on conflict do nothing;
  if found then
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reason)
    values (new.id, 5, 5, 'signup', 'Welcome credits');
  end if;
  return new;
end;
$$;

-- Two sign-up triggers make the wallet, whichever runs first. The one that makes it writes the line.
create or replace function public.sv_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(coalesce(new.email, ''), '@', 1), 'A creator'))
  on conflict (id) do nothing;
  insert into public.wallets (user_id, balance) values (new.id, 5) on conflict (user_id) do nothing;
  if found then
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reason)
    values (new.id, 5, 5, 'signup', 'Welcome credits');
  end if;
  return new;
end;
$$;

create or replace function public.sv_spend_credit(p_user uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare v_balance integer;
begin
  update public.wallets set balance = balance - 1, updated_at = now()
   where user_id = p_user and balance > 0
  returning balance into v_balance;
  if found then
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reason)
    values (p_user, -1, v_balance, 'ai', 'AI writing help');
  end if;
  return v_balance;
end;
$$;

create or replace function public.sv_refund_credit(p_user uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare v_balance integer;
begin
  update public.wallets set balance = balance + 1, updated_at = now()
   where user_id = p_user
  returning balance into v_balance;
  if found then
    insert into public.coin_transactions (user_id, amount, balance_after, kind, reason)
    values (p_user, 1, v_balance, 'refund', 'Given back because the AI did not answer');
  end if;
  return v_balance;
end;
$$;

create or replace function public.sv_add_purchase(p_session text, p_user uuid, p_pack text, p_credits integer, p_amount integer, p_currency text)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare new_balance integer;
begin
  insert into public.purchases (stripe_session_id, user_id, pack, credits, amount, currency)
  values (p_session, p_user, p_pack, p_credits, p_amount, p_currency)
  on conflict do nothing;
  if not found then return null; end if;
  insert into public.wallets (user_id, balance) values (p_user, p_credits)
  on conflict (user_id) do update set balance = public.wallets.balance + p_credits, updated_at = now()
  returning balance into new_balance;
  insert into public.coin_transactions (user_id, amount, balance_after, kind, reason)
  values (p_user, p_credits, new_balance, 'purchase', 'Bought the ' || p_pack || ' pack');
  return new_balance;
end;
$$;

create or replace function public.sv_reward_creator()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare v_balance integer;
begin
  if new.published and not coalesce(new.ai_generated, false)
     and length(coalesce(new.body, '')) >= 2000
     and not exists (select 1 from public.creator_rewards where story_id = new.id)
     and (select count(*) from public.creator_rewards where user_id = new.user_id and created_at > now() - interval '1 day') < 3 then
    insert into public.creator_rewards (story_id, user_id, credits) values (new.id, new.user_id, 2);
    update public.wallets set balance = balance + 2, updated_at = now() where user_id = new.user_id
    returning balance into v_balance;
    if found then
      insert into public.coin_transactions (user_id, amount, balance_after, kind, reason)
      values (new.user_id, 2, v_balance, 'reward', left('Published ' || coalesce(new.title, 'a story'), 200));
    end if;
  end if;
  return new;
end;
$$;

-- admin_adjust_credits already writes its own line, and the new column defaults to 'admin' for it.

-- Who published, hid or deleted a story. Titles only, never the text. Admins can read it and nobody can
-- change it from the app. An account's lines go when the account is deleted.
create table if not exists public.story_log (
  id         bigint generated always as identity primary key,
  story_id   bigint not null,
  owner_id   uuid not null references auth.users(id) on delete cascade,
  actor_id   uuid references auth.users(id) on delete set null,  -- null: the server did it
  action     text not null check (action in ('published', 'hidden', 'deleted')),
  title      text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists story_log_created_idx on public.story_log (created_at desc);
create index if not exists story_log_owner_idx on public.story_log (owner_id);
create index if not exists story_log_actor_idx on public.story_log (actor_id);
alter table public.story_log enable row level security;
revoke all on table public.story_log from public, anon, authenticated;
grant select on table public.story_log to authenticated;
drop policy if exists "admin read story log" on public.story_log;
create policy "admin read story log" on public.story_log
  for select to authenticated using ((select public.is_admin()));

create or replace function public.sv_log_story_change()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_story public.stories%rowtype;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_story := old; v_action := 'deleted';
  else
    v_story := new; v_action := case when new.published then 'published' else 'hidden' end;
    if tg_op = 'INSERT' and not coalesce(new.published, false) then return null; end if;
    if tg_op = 'UPDATE' and coalesce(new.published, false) = coalesce(old.published, false) then return null; end if;
  end if;
  -- When a whole account is deleted its stories go too, and nothing of them is kept.
  if exists (select 1 from auth.users where id = v_story.user_id) then
    insert into public.story_log (story_id, owner_id, actor_id, action, title)
    values (v_story.id, v_story.user_id, auth.uid(), v_action, left(coalesce(v_story.title, ''), 300));
  end if;
  return null;
exception when others then
  -- Keeping the record must never stop someone saving their story.
  raise warning 'story_log: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists sv_log_story_change on public.stories;
create trigger sv_log_story_change after insert or delete or update of published on public.stories
  for each row execute function public.sv_log_story_change();

revoke all on function public.sv_new_wallet(), public.sv_handle_new_user(), public.sv_reward_creator(), public.sv_log_story_change()
  from public, anon, authenticated, service_role;
revoke all on function public.sv_spend_credit(uuid), public.sv_refund_credit(uuid),
  public.sv_add_purchase(text, uuid, text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.sv_spend_credit(uuid), public.sv_refund_credit(uuid),
  public.sv_add_purchase(text, uuid, text, integer, integer, text) to service_role;

-- Tells the app about the changes straight away.
notify pgrst, 'reload schema';
commit;

-- What you should see: true, true, true, true, and how many accounts have free Plus.
select to_regprocedure('public.sv_activate_beta_plus()') is null as self_service_gone,
       to_regprocedure('public.admin_set_beta_plus(uuid, boolean)') is not null as plus_button_ready,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coin_transactions' and column_name = 'kind') as credit_history_ready,
       exists (select 1 from pg_trigger where tgname = 'sv_log_story_change') as story_log_ready,
       (select count(*) from public.storyverse_subscriptions where status = 'beta') as accounts_with_free_plus;
