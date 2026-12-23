-- Bot Wheel: the author's direction box and selected options travel with each batch,
-- so every writing, rewriting and review step (and every resume) uses the same choices.
alter table public.bot_batches add column if not exists wheel_settings jsonb;
comment on column public.bot_batches.wheel_settings is
  'Bot Wheel settings for this batch: {direction, choices, rules_version}. Written by story-bot when the batch opens.';
