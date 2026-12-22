-- Applied to the production Supabase project on 2026-12-22.
-- Keep these decision RPCs server-side only. Do not grant to anon or authenticated.
GRANT EXECUTE ON FUNCTION public.approve_story_bot_batch(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.reject_story_bot_batch(uuid) TO service_role;
