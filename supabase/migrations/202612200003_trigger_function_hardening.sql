-- Trigger-only SECURITY DEFINER functions must not be callable as public RPC endpoints.
-- Existing auth-user and story triggers continue to invoke these functions.
revoke all on function public.sv_handle_new_user() from public, anon, authenticated;
revoke all on function public.sv_reward_creator() from public, anon, authenticated;

comment on function public.sv_handle_new_user() is
  'Trigger-only function: creates the initial profile and wallet for a newly registered user.';
comment on function public.sv_reward_creator() is
  'Trigger-only function: awards eligible creator credits after a qualifying story publication.';
