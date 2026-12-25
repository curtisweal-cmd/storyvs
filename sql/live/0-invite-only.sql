-- Storyvs: only invited people can make an account. Runs first, so nothing else can hold up the lock.
-- Same code as supabase/migrations/20261225060000_invite_only_signup.sql. It is safe to run twice.
begin;
-- Invitation only: a new account can be made only for an email the owner has invited.
--
-- The check sits on auth.users itself, so it covers every way of making an account, not only the app's button.
-- It looks at new accounts only. People who already have one log in, reset passwords and confirm as before.

create table if not exists public.signup_invites (
  email      text primary key check (email = lower(btrim(email))),
  invited_by uuid references auth.users(id) on delete set null,
  invited_at timestamptz not null default now()
);
-- Reached only through the functions below, because it holds people's email addresses.
alter table public.signup_invites enable row level security;
revoke all on table public.signup_invites from public, anon, authenticated;

create or replace function public.sv_require_invite()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  -- No email (a phone or guest account) counts as not invited.
  if not exists (select 1 from public.signup_invites i where i.email = lower(btrim(new.email))) then
    raise exception 'Storyvs is by invitation only.';
  end if;
  return new;
end;
$function$;
revoke all on function public.sv_require_invite() from public, anon, authenticated;

drop trigger if exists sv_require_invite on auth.users;
create trigger sv_require_invite before insert on auth.users
  for each row execute function public.sv_require_invite();

create or replace function public.admin_invites()
returns table (email text, invited_at timestamptz, status text)
language plpgsql
stable
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  return query
    select i.email, i.invited_at,
           case when u.id is null then 'waiting' when u.email_confirmed_at is null then 'unconfirmed' else 'joined' end
      from public.signup_invites i
      left join auth.users u on lower(u.email) = i.email
     order by i.invited_at desc;
end;
$function$;

create or replace function public.admin_invite(p_email text)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_email text := lower(btrim(p_email));
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if v_email is null or length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'That does not look like an email address';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'That person already has an account';
  end if;
  insert into public.signup_invites (email, invited_by) values (v_email, auth.uid())
  on conflict (email) do nothing;
  return v_email;
end;
$function$;

-- Takes back an invitation. An account already made with it is left alone.
create or replace function public.admin_uninvite(p_email text)
returns boolean
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  delete from public.signup_invites where email = lower(btrim(p_email));
  return found;
end;
$function$;

revoke all on function public.admin_invites() from public, anon;
revoke all on function public.admin_invite(text) from public, anon;
revoke all on function public.admin_uninvite(text) from public, anon;
grant execute on function public.admin_invites() to authenticated;
grant execute on function public.admin_invite(text) to authenticated;
grant execute on function public.admin_uninvite(text) to authenticated;

notify pgrst, 'reload schema';
commit;

-- What you should see: true, and the number of accounts that already exist and keep working.
select exists (select 1 from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'sv_require_invite' and tgenabled = 'O') as invite_only_on,
       (select count(*) from auth.users) as accounts_kept;
