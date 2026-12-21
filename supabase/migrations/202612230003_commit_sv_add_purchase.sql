-- Commit live sv_add_purchase(). Body and signature VERBATIM from live.
-- Called by payments/index.ts via service-role client.
-- Idempotent via ON CONFLICT DO NOTHING against unique stripe_session_id.
-- Permissions: service_role only.

create or replace function public.sv_add_purchase(
  p_session text, p_user uuid, p_pack text,
  p_credits integer, p_amount integer, p_currency text
)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare new_balance integer;
begin
  insert into public.purchases (
    stripe_session_id, user_id, pack, credits, amount, currency
  ) values (
    p_session, p_user, p_pack, p_credits, p_amount, p_currency
  ) on conflict do nothing;
  if not found then return null; end if;
  insert into public.wallets (user_id, balance)
  values (p_user, p_credits)
  on conflict (user_id) do update
    set balance = public.wallets.balance + p_credits, updated_at = now()
  returning balance into new_balance;
  return new_balance;
end
$function$;

revoke execute on function public.sv_add_purchase(
  text, uuid, text, integer, integer, text
) from public, anon, authenticated;

 grant execute on function public.sv_add_purchase(
  text, uuid, text, integer, integer, text
) to service_role;
