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
