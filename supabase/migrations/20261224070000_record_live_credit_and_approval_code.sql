-- Record of database code that was already live but had never been committed.
-- Read from the live database on 24 Dec 2026. It changes nothing there: it is here so the repo can
-- rebuild the credit and bot approval parts. It does not need to be run on the live database.

create table if not exists public.coin_transactions (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  actor_id      uuid not null references auth.users(id),
  amount        integer not null check (amount <> 0),
  balance_after integer not null check (balance_after >= 0),
  reason        text not null default 'Admin credit adjustment',
  created_at    timestamptz not null default now()
);
alter table public.coin_transactions enable row level security;
revoke all on table public.coin_transactions from public, anon, authenticated;
grant select on table public.coin_transactions to authenticated;
drop policy if exists "Admins read coin transactions" on public.coin_transactions;
create policy "Admins read coin transactions" on public.coin_transactions
  for select to authenticated using ((select public.is_admin()));

-- Five credits for every new account.
CREATE OR REPLACE FUNCTION public.sv_new_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.wallets (user_id, balance) values (new.id, 5) on conflict do nothing;
  return new;
end $function$;
revoke all on function public.sv_new_wallet() from public, anon, authenticated, service_role;
drop trigger if exists sv_on_signup on auth.users;
create trigger sv_on_signup after insert on auth.users for each row execute function public.sv_new_wallet();

-- Give credits and Set credits on the Admin page.
CREATE OR REPLACE FUNCTION public.admin_adjust_credits(p_user_id uuid, p_amount integer, p_reason text DEFAULT 'Admin credit adjustment'::text)
 RETURNS TABLE(new_balance integer, transaction_id bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_balance integer;
  v_reason text;
  v_transaction_id bigint;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_user_id is null then
    raise exception 'A user must be selected';
  end if;
  if p_amount is null or p_amount = 0 then
    raise exception 'Coin amount must not be zero';
  end if;
  if abs(p_amount::bigint) > 1000000 then
    raise exception 'A single adjustment cannot exceed 1,000,000 coins';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'User account not found';
  end if;

  insert into public.wallets(user_id, balance, updated_at)
  values (p_user_id, 0, now())
  on conflict (user_id) do nothing;

  select w.balance into v_balance
  from public.wallets w
  where w.user_id = p_user_id
  for update;

  if v_balance + p_amount < 0 then
    raise exception 'This adjustment would make the wallet balance negative';
  end if;

  v_balance := v_balance + p_amount;
  update public.wallets
  set balance = v_balance, updated_at = now()
  where user_id = p_user_id;

  v_reason := left(coalesce(nullif(trim(p_reason), ''), 'Admin credit adjustment'), 200);
  insert into public.coin_transactions(user_id, actor_id, amount, balance_after, reason)
  values (p_user_id, auth.uid(), p_amount, v_balance, v_reason)
  returning id into v_transaction_id;

  return query select v_balance, v_transaction_id;
end;
$function$;
revoke all on function public.admin_adjust_credits(uuid, integer, text) from public, anon, authenticated, service_role;
grant execute on function public.admin_adjust_credits(uuid, integer, text) to authenticated;

-- Free beta Plus as it was live. The next migration replaces it, because any signed-in account could call it.
CREATE OR REPLACE FUNCTION public.sv_activate_beta_plus()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user uuid := auth.uid();
  v_existing public.storyverse_subscriptions%rowtype;
begin
  if v_user is null then
    raise exception 'You must be signed in to activate beta Plus.';
  end if;

  select * into v_existing
  from public.storyverse_subscriptions
  where user_id = v_user
  for update;

  if found and v_existing.status in ('active','trialing')
     and v_existing.stripe_subscription_id is not null
     and (v_existing.current_period_end is null or v_existing.current_period_end > now()) then
    return jsonb_build_object('ok', true, 'status', v_existing.status, 'paid', true,
      'message', 'Your paid Plus membership is already active.');
  end if;

  insert into public.storyverse_subscriptions
    (user_id, stripe_customer_id, stripe_subscription_id, stripe_price_id,
     status, current_period_start, current_period_end, cancel_at_period_end, updated_at)
  values
    (v_user, null, null, null, 'beta',
     date_trunc('month', now()),
     date_trunc('month', now()) + interval '1 month',
     false, now())
  on conflict (user_id) do update set
    stripe_customer_id = null,
    stripe_subscription_id = null,
    stripe_price_id = null,
    status = 'beta',
    current_period_start = date_trunc('month', now()),
    current_period_end = date_trunc('month', now()) + interval '1 month',
    cancel_at_period_end = false,
    updated_at = now();

  return jsonb_build_object('ok', true, 'status', 'beta', 'paid', false,
    'message', 'Free beta Plus is active. You receive 100 AI generations each calendar month.');
end;
$function$;
revoke all on function public.sv_activate_beta_plus() from public, anon, authenticated, service_role;
grant execute on function public.sv_activate_beta_plus() to authenticated;

-- Saving and approving bot chapters. Called by the server only.
CREATE OR REPLACE FUNCTION public.save_story_with_versions(p_title text, p_genre text, p_description text, p_ai_generated boolean, p_user_id uuid, p_story_plan jsonb, p_versions jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_story_id bigint;
  v_version jsonb;
  v_first_body text;
  v_final_body text;
begin
  if p_user_id is null then
    raise exception 'save_story_with_versions: p_user_id is required';
  end if;
  if coalesce(length(trim(p_title)), 0) = 0 then
    raise exception 'save_story_with_versions: title is required';
  end if;
  if p_versions is null or jsonb_typeof(p_versions) <> 'array'
     or jsonb_array_length(p_versions) = 0 then
    raise exception 'save_story_with_versions: no versions provided';
  end if;
  if jsonb_array_length(p_versions) > 3 then
    raise exception 'save_story_with_versions: at most three versions may be provided';
  end if;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    if coalesce(length(trim(v_version->>'body')), 0) = 0 then
      raise exception 'save_story_with_versions: empty body';
    end if;
  end loop;

  v_first_body := p_versions->0->>'body';
  v_final_body := p_versions->(jsonb_array_length(p_versions)-1)->>'body';

  insert into public.stories
    (user_id, title, genre, description, ai_generated, story_plan, body, original_body, edited_body)
  values
    (p_user_id, p_title, coalesce(p_genre, 'Other'), coalesce(p_description, ''),
     coalesce(p_ai_generated, false), coalesce(p_story_plan, '{}'::jsonb),
     v_first_body, v_first_body, v_first_body)
  returning id into v_story_id;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    insert into public.story_versions
      (story_id, user_id, title, genre, description, body, story_plan)
    values
      (v_story_id, p_user_id,
       coalesce(nullif(v_version->>'title', ''), p_title),
       coalesce(p_genre, 'Other'), coalesce(p_description, ''),
       v_version->>'body', coalesce(p_story_plan, '{}'::jsonb));
  end loop;

  update public.stories
     set body = v_final_body,
         edited_body = v_final_body,
         story_plan = coalesce(p_story_plan, '{}'::jsonb),
         updated_at = now()
   where id = v_story_id
     and user_id = p_user_id;

  return v_story_id;
end;
$function$;
revoke all on function public.save_story_with_versions(text, text, text, boolean, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_story_with_versions(text, text, text, boolean, uuid, jsonb, jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.append_story_with_versions(p_story_id bigint, p_title text, p_genre text, p_description text, p_user_id uuid, p_story_plan jsonb, p_versions jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_owner uuid;
  v_version jsonb;
  v_body text;
begin
  if p_story_id is null or p_user_id is null then
    raise exception 'append_story_with_versions: story id and user id are required';
  end if;
  if p_versions is null or jsonb_typeof(p_versions) <> 'array'
     or jsonb_array_length(p_versions) = 0
     or jsonb_array_length(p_versions) > 3 then
    raise exception 'append_story_with_versions: provide one to three versions';
  end if;

  select user_id into v_owner
    from public.stories
   where id = p_story_id
   for update;
  if not found or v_owner is distinct from p_user_id then
    raise exception 'append_story_with_versions: story not found for this owner';
  end if;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    if coalesce(length(trim(v_version->>'body')), 0) = 0 then
      raise exception 'append_story_with_versions: empty body';
    end if;
  end loop;

  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    insert into public.story_versions
      (story_id, user_id, title, genre, description, body, story_plan)
    values
      (p_story_id, p_user_id,
       coalesce(nullif(v_version->>'title', ''), p_title),
       coalesce(p_genre, 'Other'), coalesce(p_description, ''),
       v_version->>'body', coalesce(p_story_plan, '{}'::jsonb));
  end loop;

  v_body := p_versions->(jsonb_array_length(p_versions)-1)->>'body';
  update public.stories
     set title = coalesce(nullif(p_title, ''), title),
         genre = coalesce(p_genre, genre),
         description = coalesce(p_description, description),
         body = v_body,
         edited_body = v_body,
         story_plan = coalesce(p_story_plan, '{}'::jsonb),
         updated_at = now()
   where id = p_story_id
     and user_id = p_user_id;

  return p_story_id;
end;
$function$;
revoke all on function public.append_story_with_versions(bigint, text, text, text, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.append_story_with_versions(bigint, text, text, text, uuid, jsonb, jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.append_story_bot_batch(p_story_id bigint, p_title text, p_genre text, p_description text, p_user_id uuid, p_bot_id text, p_expected_body text, p_story_plan jsonb, p_versions jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_owner uuid; v_current_body text; v_published boolean; v_novel_bot text;
  v_previous text; v_body text; v_version jsonb; v_count integer;
begin
  if p_story_id is null or p_user_id is null then raise exception 'bot append: story id and user id are required'; end if;
  if p_bot_id is null or p_bot_id not in ('dark_fantasy','contemporary_romance') then raise exception 'bot append: unknown bot identity'; end if;
  if p_versions is null or jsonb_typeof(p_versions) <> 'array' then raise exception 'bot append: versions must be an array'; end if;
  v_count := jsonb_array_length(p_versions);
  if v_count < 1 or v_count > 3 then raise exception 'bot append: provide one to three cumulative snapshots'; end if;
  select s.user_id,coalesce(s.body,''),coalesce(s.published,false) into v_owner,v_current_body,v_published
    from public.stories s where s.id=p_story_id for update;
  if not found or v_owner is distinct from p_user_id then raise exception 'bot append: story not found for this owner'; end if;
  if v_published then raise exception 'bot append: published manuscripts are locked'; end if;
  if v_current_body is distinct from coalesce(p_expected_body,'') then
    raise exception 'bot append conflict: manuscript changed since the bot read it; no changes applied';
  end if;
  select n.bot_id into v_novel_bot from public.novels n
   where n.story_id=p_story_id and n.user_id=p_user_id and n.deleted_at is null
   order by n.updated_at desc limit 1 for update;
  if not found or v_novel_bot is distinct from p_bot_id then raise exception 'bot append denied: this novel belongs to a different bot'; end if;
  v_previous:=v_current_body;
  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    v_body:=coalesce(v_version->>'body','');
    if length(trim(v_body))=0 then raise exception 'bot append: empty snapshot'; end if;
    if length(v_previous)>0 then
      if left(v_body,length(v_previous)) is distinct from v_previous
        or substring(v_body from length(v_previous)+1 for 2) <> E'\n\n'
        or length(v_body)<=length(v_previous)+2 then
        raise exception 'bot append denied: snapshots must append new chapter text without changing prior manuscript text';
      end if;
    end if;
    v_previous:=v_body;
  end loop;
  for v_version in select value from jsonb_array_elements(p_versions) as versions(value) loop
    insert into public.story_versions(story_id,user_id,title,genre,description,body,story_plan)
    values(p_story_id,p_user_id,coalesce(nullif(v_version->>'title',''),p_title),
      coalesce(p_genre,'Other'),coalesce(p_description,''),v_version->>'body',coalesce(p_story_plan,'{}'::jsonb));
  end loop;
  update public.stories set title=coalesce(nullif(p_title,''),title),
    genre=coalesce(p_genre,genre),description=coalesce(p_description,description),
    body=v_previous,edited_body=v_previous,story_plan=coalesce(p_story_plan,'{}'::jsonb),updated_at=now()
   where id=p_story_id and user_id=p_user_id;
  return p_story_id;
end;
$function$;
revoke all on function public.append_story_bot_batch(bigint, text, text, text, uuid, text, text, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.append_story_bot_batch(bigint, text, text, text, uuid, text, text, jsonb, jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.claim_story_bot_batch(p_batch_id uuid, p_lock_seconds integer DEFAULT 170)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  update public.bot_batches
     set locked_until = now() + make_interval(secs => greatest(60, least(coalesce(p_lock_seconds, 170), 240)))
   where batch_id = p_batch_id
     and (locked_until is null or locked_until < now());
  return found;
end;
$function$;
revoke all on function public.claim_story_bot_batch(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.claim_story_bot_batch(uuid, integer) to service_role;

CREATE OR REPLACE FUNCTION public.approve_story_bot_batch(p_batch_id uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare b public.bot_batches%rowtype; w jsonb; v_story bigint;
begin
  select * into b from public.bot_batches where batch_id = p_batch_id for update;
  if not found or b.status is distinct from 'reviewed' or b.working_state->>'stage' is distinct from 'awaiting_approval' then
    raise exception 'batch is not waiting for approval';
  end if;
  w := b.working_state;
  if w->>'story_id' is null then
    v_story := public.save_story_with_versions(w->>'title', w->>'genre', w->>'description', true,
      (w->>'user_id')::uuid, w->'story_plan', w->'versions');
    insert into public.novels(bot_id,title,status,story_id,user_id,genre,planned_chapters,last_batch_id,last_written_at,status_detail)
    values (b.bot_id, w->>'title', 'approved', v_story, (w->>'user_id')::uuid, w->>'genre',
      (w->>'planned_chapters')::int, b.batch_id, now(), 'Approved by owner')
    returning novel_id into b.novel_id;
  else
    v_story := public.append_story_bot_batch(
      p_story_id => (w->>'story_id')::bigint, p_title => w->>'title', p_genre => w->>'genre',
      p_description => w->>'description', p_user_id => (w->>'user_id')::uuid, p_bot_id => b.bot_id,
      p_expected_body => w->>'expected_body', p_story_plan => w->'story_plan', p_versions => w->'versions');
    update public.novels set last_batch_id = b.batch_id, last_written_at = now(), updated_at = now(),
      status = 'approved', status_detail = 'Approved by owner', abandoned = coalesce((w->>'finished')::boolean,false)
      where story_id = v_story and bot_id = b.bot_id returning novel_id into b.novel_id;
  end if;
  update public.bot_batches set status = 'approved', review_state = 'owner_approved', novel_id = b.novel_id,
    chapters_approved = chapters_written, working_state = '{}'::jsonb, finished_at = now()
    where batch_id = p_batch_id;
  return v_story;
end $function$;
revoke all on function public.approve_story_bot_batch(uuid) from public, anon, authenticated, service_role;
grant execute on function public.approve_story_bot_batch(uuid) to service_role;

CREATE OR REPLACE FUNCTION public.reject_story_bot_batch(p_batch_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  update public.bot_batches set status = 'blocked', review_state = 'owner_rejected',
    blocked_reason = 'Rejected by owner', finished_at = now()
    where batch_id = p_batch_id and status = 'reviewed' and working_state->>'stage' = 'awaiting_approval';
  if not found then raise exception 'batch is not waiting for approval'; end if;
end $function$;
revoke all on function public.reject_story_bot_batch(uuid) from public, anon, authenticated, service_role;
grant execute on function public.reject_story_bot_batch(uuid) to service_role;
