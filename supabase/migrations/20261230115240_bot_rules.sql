-- The owner's rules for the bots, set in the Control Matrix. Only the server reads or writes them:
-- the story-bot function checks that the signed-in person is the owner first.
create table if not exists public.bot_rules (
  rule_set text primary key default 'owner' check (rule_set = 'owner'),
  rules jsonb not null default '{}'::jsonb check (jsonb_typeof(rules) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.bot_rules enable row level security;
revoke all on public.bot_rules from public, anon, authenticated;
grant select, insert, update on public.bot_rules to service_role;
