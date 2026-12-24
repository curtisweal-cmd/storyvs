-- TEST project only. Run after schema.sql. Never run this on the live database.
-- Only invited emails can sign up, so a stranger who finds the address can't use the AI key.
-- Invited accounts skip the confirmation email, become admin and start with 500 test credits.
create table public.test_invites (email text primary key);
alter table public.test_invites enable row level security;
revoke all on public.test_invites from public, anon, authenticated, service_role;

create function public.test_check_invite() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.test_invites i where lower(i.email) = lower(new.email)) then
    raise exception 'This test copy is by invitation only.';
  end if;
  new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  return new;
end $$;
create trigger test_check_invite before insert on auth.users for each row execute function public.test_check_invite();

-- The name starts with zz so it runs after the triggers that make the profile and wallet.
create function public.test_welcome() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admins (user_id) values (new.id) on conflict do nothing;
  update public.wallets set balance = 500 where user_id = new.id;
  return new;
end $$;
create trigger zz_test_welcome after insert on auth.users for each row execute function public.test_welcome();
revoke all on function public.test_check_invite(), public.test_welcome() from public, anon, authenticated;

-- Then add the invited email by hand. Don't commit it, this repository is public:
-- insert into public.test_invites values ('...');
