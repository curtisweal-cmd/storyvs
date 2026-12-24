-- Structure of the StoryVerse database for the separate TEST copy. No stories, accounts or keys.
set check_function_bodies=off;
create extension if not exists pgcrypto with schema extensions;
create table public.admins (
 "user_id" uuid not null,
 "added_at" timestamp with time zone default now()
);
create table public.ai_spend (
 "id" bigint generated always as identity not null,
 "provider" text not null,
 "model" text not null,
 "function_name" text not null,
 "input_tokens" bigint default 0 not null,
 "output_tokens" bigint default 0 not null,
 "cents" numeric(14,6) default 0 not null,
 "month_bucket" date default (date_trunc('month'::text, now()))::date not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.art (
 "id" bigint generated always as identity not null,
 "user_id" uuid default auth.uid() not null,
 "author" text,
 "title" text not null,
 "type" text,
 "image_url" text not null,
 "created_at" timestamp with time zone default now()
);
create table public.bot_batches (
 "batch_id" uuid default gen_random_uuid() not null,
 "novel_id" uuid,
 "bot_id" text not null,
 "start_chapter" integer not null,
 "end_chapter" integer not null,
 "words_produced" integer default 0 not null,
 "gemini_attempts" integer default 0 not null,
 "final_verdict" text,
 "gemini_notes" text,
 "cost_usd" numeric(10,6) default 0 not null,
 "status" text default 'staging'::text not null,
 "commit_hash" text,
 "started_at" timestamp with time zone default now() not null,
 "finished_at" timestamp with time zone,
 "chapters_planned" integer default 3 not null,
 "chapters_written" integer default 0 not null,
 "chapters_approved" integer default 0 not null,
 "idempotency_key" text,
 "run_window" timestamp with time zone,
 "review_state" text default 'pending'::text not null,
 "blocked_reason" text,
 "cost_cents_actual" numeric(12,4) default 0 not null,
 "provider" text,
 "error" text,
 "working_state" jsonb default '{}'::jsonb not null,
 "locked_until" timestamp with time zone
);
create table public.bot_budget_ledger (
 "entry_id" uuid default gen_random_uuid() not null,
 "bot_id" text not null,
 "batch_id" uuid,
 "month_utc" date not null,
 "cost_usd" numeric(10,6) not null,
 "description" text,
 "created_at" timestamp with time zone default now() not null
);
create table public.bot_config (
 "bot_id" text not null,
 "display_name" text not null,
 "genre" text not null,
 "persona_prompt" text not null,
 "target_words_per_day" integer default 6000 not null,
 "batch_chapters" integer default 3 not null,
 "active" boolean default true not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public.bot_daily_words (
 "bot_id" text not null,
 "day_utc" date not null,
 "words_produced" integer default 0 not null,
 "target_words" integer default 6000 not null,
 "met_target" boolean default false not null
);
create table public.bot_writing_store (
 "id" bigint generated always as identity not null,
 "batch_id" text not null,
 "bot_id" text,
 "story_title" text,
 "chapter_number" integer,
 "chapter_title" text,
 "kind" text not null,
 "body" text not null,
 "body_hash" text generated always as (md5(body)) stored,
 "created_at" timestamp with time zone default now() not null
);
create table public.coin_transactions (
 "id" bigint generated always as identity not null,
 "user_id" uuid not null,
 "actor_id" uuid not null,
 "amount" integer not null,
 "balance_after" integer not null,
 "reason" text default 'Admin credit adjustment'::text not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.collaboration_comments (
 "id" bigint generated always as identity not null,
 "post_id" bigint not null,
 "user_id" uuid default auth.uid() not null,
 "author" text default 'A creator'::text not null,
 "body" text not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.collaboration_forums (
 "id" bigint generated always as identity not null,
 "slug" text not null,
 "title" text not null,
 "description" text default ''::text not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.collaboration_posts (
 "id" bigint generated always as identity not null,
 "forum_id" bigint not null,
 "user_id" uuid default auth.uid() not null,
 "author" text default 'A creator'::text not null,
 "post_type" text default 'discussion'::text not null,
 "title" text not null,
 "body" text not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public.creator_rewards (
 "story_id" bigint not null,
 "user_id" uuid not null,
 "credits" integer not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.ideas (
 "id" bigint generated always as identity not null,
 "user_id" uuid default auth.uid() not null,
 "author" text,
 "text" text not null,
 "created_at" timestamp with time zone default now()
);
create table public.library_ai_budget (
 "id" boolean default true not null,
 "monthly_cap_usd" numeric(10,2) default 30.00 not null,
 "month_start" date default (date_trunc('month'::text, now()))::date not null,
 "spent_usd" numeric(10,4) default 0 not null,
 "reserved_usd" numeric(10,4) default 0 not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public.novel_chapter_versions (
 "version_id" uuid default gen_random_uuid() not null,
 "chapter_id" uuid not null,
 "revision" integer not null,
 "content" text not null,
 "word_count" integer not null,
 "content_hash" text not null,
 "gemini_verdict" text,
 "gemini_notes" text,
 "created_at" timestamp with time zone default now() not null
);
create table public.novel_chapters (
 "chapter_id" uuid default gen_random_uuid() not null,
 "novel_id" uuid not null,
 "chapter_index" integer not null,
 "title" text,
 "content" text not null,
 "word_count" integer not null,
 "content_hash" text not null,
 "batch_id" uuid,
 "approved_by_gemini" boolean default false not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.novel_state (
 "novel_id" uuid not null,
 "character_bible" jsonb default '{}'::jsonb not null,
 "plot_threads" jsonb default '[]'::jsonb not null,
 "continuity_notes" text default ''::text not null,
 "last_chapter_index" integer default 0 not null,
 "last_chapter_hash" text default ''::text not null,
 "total_word_count" integer default 0 not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public.novel_story_sync_state (
 "novel_id" uuid not null,
 "story_id" bigint not null,
 "last_synced_body" text not null,
 "synced_at" timestamp with time zone default now() not null
);
create table public.novels (
 "novel_id" uuid default gen_random_uuid() not null,
 "bot_id" text not null,
 "title" text,
 "status" text default 'active'::text not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null,
 "deleted_at" timestamp with time zone,
 "story_id" bigint,
 "user_id" uuid,
 "genre" text,
 "planned_chapters" integer,
 "last_batch_id" uuid,
 "last_written_at" timestamp with time zone,
 "status_detail" text,
 "abandoned" boolean default false not null
);
create table public.profiles (
 "id" uuid not null,
 "name" text,
 "about" text,
 "created_at" timestamp with time zone default now()
);
create table public.purchases (
 "stripe_session_id" text not null,
 "user_id" uuid not null,
 "pack" text,
 "credits" integer not null,
 "amount" integer,
 "currency" text,
 "created_at" timestamp with time zone default now()
);
create table public.stories (
 "id" bigint generated always as identity not null,
 "user_id" uuid default auth.uid() not null,
 "author_id" text,
 "title" text not null,
 "genre" text,
 "description" text,
 "body" text,
 "published" boolean default false not null,
 "created_at" timestamp with time zone default now(),
 "updated_at" timestamp with time zone default now(),
 "ai_generated" boolean default false not null,
 "character_names" text[],
 "original_body" text default ''::text,
 "edited_body" text default ''::text,
 "story_plan" jsonb default '{}'::jsonb not null
);
create table public.story_chapter_versions (
 "id" uuid default gen_random_uuid() not null,
 "chapter_id" uuid not null,
 "version_number" integer not null,
 "title" text default ''::text not null,
 "body" text default ''::text not null,
 "reason" text default 'autosave'::text not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.story_chapters (
 "id" uuid default gen_random_uuid() not null,
 "story_id" bigint not null,
 "chapter_number" integer not null,
 "title" text default ''::text not null,
 "body" text default ''::text not null,
 "status" text default 'draft'::text not null,
 "word_count" integer default 0 not null,
 "created_at" timestamp with time zone default now() not null,
 "updated_at" timestamp with time zone default now() not null,
 "bot_id" text,
 "review" jsonb default '{}'::jsonb not null,
 "approved" boolean default false not null,
 "reviewed_at" timestamp with time zone,
 "approved_at" timestamp with time zone,
 "review_score" integer,
 "review_error" text,
 "writer_bot" text,
 "reviewer_bots" text[] default '{}'::text[] not null,
 "rewrite_count" integer default 0 not null
);
create table public.story_sections (
 "id" uuid default gen_random_uuid() not null,
 "story_id" bigint not null,
 "section_type" text not null,
 "section_key" text default 'main'::text not null,
 "content" jsonb default '{}'::jsonb not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public.story_series (
 "story_id" bigint not null,
 "summary" text default ''::text not null,
 "chapters" integer default 1 not null,
 "active" boolean default true not null,
 "last_run" timestamp with time zone,
 "created_at" timestamp with time zone default now() not null,
 "bot_key" text,
 "daily_words" integer default 0 not null,
 "daily_date" date,
 "batch_chapters" integer default 0 not null,
 "lock_until" timestamp with time zone,
 "last_error" text
);
create table public.story_versions (
 "id" bigint generated always as identity not null,
 "story_id" bigint not null,
 "user_id" uuid not null,
 "title" text default 'Untitled'::text not null,
 "genre" text default 'Other'::text not null,
 "description" text default ''::text not null,
 "body" text default ''::text not null,
 "story_plan" jsonb default '{}'::jsonb not null,
 "created_at" timestamp with time zone default now() not null
);
create table public.story_views (
 "id" bigint generated always as identity not null,
 "story_id" bigint not null,
 "viewer" uuid,
 "viewed_at" timestamp with time zone default now() not null
);
create table public.storyverse_ai_usage (
 "user_id" uuid not null,
 "period_start" timestamp with time zone not null,
 "used" integer default 0 not null
);
create table public.storyverse_billing_events (
 "stripe_event_id" text not null,
 "event_type" text not null,
 "received_at" timestamp with time zone default now() not null,
 "handled" boolean default false not null,
 "note" text
);
create table public.storyverse_subscriptions (
 "user_id" uuid not null,
 "stripe_customer_id" text,
 "stripe_subscription_id" text,
 "stripe_price_id" text,
 "status" text default 'inactive'::text not null,
 "current_period_start" timestamp with time zone,
 "current_period_end" timestamp with time zone,
 "cancel_at_period_end" boolean default false not null,
 "updated_at" timestamp with time zone default now() not null
);
create table public.wallets (
 "user_id" uuid not null,
 "balance" integer default 0 not null,
 "updated_at" timestamp with time zone default now()
);
alter table public.admins add constraint "admins_pkey" PRIMARY KEY (user_id);
alter table public.ai_spend add constraint "ai_spend_pkey" PRIMARY KEY (id);
alter table public.art add constraint "art_pkey" PRIMARY KEY (id);
alter table public.bot_batches add constraint "bot_batches_pkey" PRIMARY KEY (batch_id);
alter table public.bot_budget_ledger add constraint "bot_budget_ledger_pkey" PRIMARY KEY (entry_id);
alter table public.bot_config add constraint "bot_config_pkey" PRIMARY KEY (bot_id);
alter table public.bot_daily_words add constraint "bot_daily_words_pkey" PRIMARY KEY (bot_id, day_utc);
alter table public.bot_writing_store add constraint "bot_writing_store_batch_id_kind_body_hash_key" UNIQUE (batch_id, kind, body_hash);
alter table public.bot_writing_store add constraint "bot_writing_store_pkey" PRIMARY KEY (id);
alter table public.coin_transactions add constraint "coin_transactions_pkey" PRIMARY KEY (id);
alter table public.collaboration_comments add constraint "collaboration_comments_pkey" PRIMARY KEY (id);
alter table public.collaboration_forums add constraint "collaboration_forums_pkey" PRIMARY KEY (id);
alter table public.collaboration_forums add constraint "collaboration_forums_slug_key" UNIQUE (slug);
alter table public.collaboration_posts add constraint "collaboration_posts_pkey" PRIMARY KEY (id);
alter table public.creator_rewards add constraint "creator_rewards_pkey" PRIMARY KEY (story_id);
alter table public.ideas add constraint "ideas_pkey" PRIMARY KEY (id);
alter table public.library_ai_budget add constraint "library_ai_budget_pkey" PRIMARY KEY (id);
alter table public.novel_chapter_versions add constraint "novel_chapter_versions_pkey" PRIMARY KEY (version_id);
alter table public.novel_chapter_versions add constraint "novel_chapter_versions_unique" UNIQUE (chapter_id, revision);
alter table public.novel_chapters add constraint "novel_chapters_pkey" PRIMARY KEY (chapter_id);
alter table public.novel_chapters add constraint "novel_chapters_unique_index" UNIQUE (novel_id, chapter_index);
alter table public.novel_state add constraint "novel_state_pkey" PRIMARY KEY (novel_id);
alter table public.novel_story_sync_state add constraint "novel_story_sync_state_pkey" PRIMARY KEY (novel_id);
alter table public.novel_story_sync_state add constraint "novel_story_sync_state_story_unique" UNIQUE (story_id);
alter table public.novels add constraint "novels_bot_title_uniq" UNIQUE (bot_id, title);
alter table public.novels add constraint "novels_pkey" PRIMARY KEY (novel_id);
alter table public.profiles add constraint "profiles_pkey" PRIMARY KEY (id);
alter table public.purchases add constraint "purchases_pkey" PRIMARY KEY (stripe_session_id);
alter table public.stories add constraint "stories_pkey" PRIMARY KEY (id);
alter table public.story_chapter_versions add constraint "story_chapter_versions_chapter_id_version_number_key" UNIQUE (chapter_id, version_number);
alter table public.story_chapter_versions add constraint "story_chapter_versions_pkey" PRIMARY KEY (id);
alter table public.story_chapters add constraint "story_chapters_pkey" PRIMARY KEY (id);
alter table public.story_chapters add constraint "story_chapters_story_id_chapter_number_key" UNIQUE (story_id, chapter_number);
alter table public.story_sections add constraint "story_sections_pkey" PRIMARY KEY (id);
alter table public.story_sections add constraint "story_sections_story_id_section_type_section_key_key" UNIQUE (story_id, section_type, section_key);
alter table public.story_series add constraint "story_series_pkey" PRIMARY KEY (story_id);
alter table public.story_versions add constraint "story_versions_pkey" PRIMARY KEY (id);
alter table public.story_views add constraint "story_views_pkey" PRIMARY KEY (id);
alter table public.storyverse_ai_usage add constraint "storyverse_ai_usage_pkey" PRIMARY KEY (user_id);
alter table public.storyverse_billing_events add constraint "storyverse_billing_events_pkey" PRIMARY KEY (stripe_event_id);
alter table public.storyverse_subscriptions add constraint "storyverse_subscriptions_pkey" PRIMARY KEY (user_id);
alter table public.storyverse_subscriptions add constraint "storyverse_subscriptions_stripe_customer_id_key" UNIQUE (stripe_customer_id);
alter table public.storyverse_subscriptions add constraint "storyverse_subscriptions_stripe_subscription_id_key" UNIQUE (stripe_subscription_id);
alter table public.wallets add constraint "wallets_pkey" PRIMARY KEY (user_id);
alter table public.bot_batches add constraint "bot_batches_status_check" CHECK ((status = ANY (ARRAY['staging'::text, 'pending'::text, 'running'::text, 'partially_written'::text, 'written'::text, 'reviewing'::text, 'reviewed'::text, 'approved'::text, 'published'::text, 'blocked'::text, 'failed'::text, 'skipped'::text])));
alter table public.bot_writing_store add constraint "bot_writing_store_kind_check" CHECK ((kind = ANY (ARRAY['passed_review'::text, 'unapproved_draft'::text])));
alter table public.coin_transactions add constraint "coin_transactions_amount_check" CHECK ((amount <> 0));
alter table public.coin_transactions add constraint "coin_transactions_balance_after_check" CHECK ((balance_after >= 0));
alter table public.collaboration_comments add constraint "collaboration_comments_body_nonempty" CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 4000)));
alter table public.collaboration_posts add constraint "collaboration_posts_body_nonempty" CHECK (((length(btrim(body)) >= 1) AND (length(btrim(body)) <= 12000)));
alter table public.collaboration_posts add constraint "collaboration_posts_post_type_check" CHECK ((post_type = ANY (ARRAY['discussion'::text, 'note'::text])));
alter table public.collaboration_posts add constraint "collaboration_posts_title_nonempty" CHECK (((length(btrim(title)) >= 1) AND (length(btrim(title)) <= 140)));
alter table public.library_ai_budget add constraint "library_ai_budget_id_check" CHECK ((id = true));
alter table public.library_ai_budget add constraint "library_ai_budget_monthly_cap_usd_check" CHECK ((monthly_cap_usd = 30.00));
alter table public.library_ai_budget add constraint "library_ai_budget_reserved_usd_check" CHECK ((reserved_usd >= (0)::numeric));
alter table public.library_ai_budget add constraint "library_ai_budget_spent_usd_check" CHECK ((spent_usd >= (0)::numeric));
alter table public.story_chapter_versions add constraint "story_chapter_versions_version_number_check" CHECK ((version_number > 0));
alter table public.story_chapters add constraint "story_chapters_chapter_number_check" CHECK ((chapter_number > 0));
alter table public.story_chapters add constraint "story_chapters_status_check" CHECK ((status = ANY (ARRAY['draft'::text, 'in_progress'::text, 'complete'::text])));
alter table public.story_chapters add constraint "story_chapters_word_count_check" CHECK ((word_count >= 0));
alter table public.story_sections add constraint "story_sections_section_type_check" CHECK ((section_type = ANY (ARRAY['story_details'::text, 'characters'::text, 'plot'::text, 'planner'::text, 'world_building'::text, 'writing_rules'::text, 'continuity'::text, 'ai_instructions'::text])));
alter table public.storyverse_ai_usage add constraint "storyverse_ai_usage_used_check" CHECK ((used >= 0));
alter table public.wallets add constraint "wallets_balance_check" CHECK ((balance >= 0));
alter table public.admins add constraint "admins_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.art add constraint "art_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.bot_batches add constraint "bot_batches_bot_id_fkey" FOREIGN KEY (bot_id) REFERENCES bot_config(bot_id) ON DELETE RESTRICT;
alter table public.bot_batches add constraint "bot_batches_novel_id_fkey" FOREIGN KEY (novel_id) REFERENCES novels(novel_id) ON DELETE RESTRICT;
alter table public.bot_budget_ledger add constraint "bot_budget_ledger_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES bot_batches(batch_id) ON DELETE RESTRICT;
alter table public.bot_budget_ledger add constraint "bot_budget_ledger_bot_id_fkey" FOREIGN KEY (bot_id) REFERENCES bot_config(bot_id) ON DELETE RESTRICT;
alter table public.bot_daily_words add constraint "bot_daily_words_bot_id_fkey" FOREIGN KEY (bot_id) REFERENCES bot_config(bot_id) ON DELETE RESTRICT;
alter table public.coin_transactions add constraint "coin_transactions_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES auth.users(id);
alter table public.coin_transactions add constraint "coin_transactions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.collaboration_comments add constraint "collaboration_comments_post_id_fkey" FOREIGN KEY (post_id) REFERENCES collaboration_posts(id) ON DELETE CASCADE;
alter table public.collaboration_comments add constraint "collaboration_comments_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.collaboration_posts add constraint "collaboration_posts_forum_id_fkey" FOREIGN KEY (forum_id) REFERENCES collaboration_forums(id) ON DELETE CASCADE;
alter table public.collaboration_posts add constraint "collaboration_posts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.creator_rewards add constraint "creator_rewards_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.ideas add constraint "ideas_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.novel_chapter_versions add constraint "novel_chapter_versions_chapter_id_fkey" FOREIGN KEY (chapter_id) REFERENCES novel_chapters(chapter_id) ON DELETE RESTRICT;
alter table public.novel_chapters add constraint "novel_chapters_novel_id_fkey" FOREIGN KEY (novel_id) REFERENCES novels(novel_id) ON DELETE RESTRICT;
alter table public.novel_state add constraint "novel_state_novel_id_fkey" FOREIGN KEY (novel_id) REFERENCES novels(novel_id) ON DELETE RESTRICT;
alter table public.novel_story_sync_state add constraint "novel_story_sync_state_novel_id_fkey" FOREIGN KEY (novel_id) REFERENCES novels(novel_id) ON DELETE CASCADE;
alter table public.novel_story_sync_state add constraint "novel_story_sync_state_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.novels add constraint "novels_bot_id_fkey" FOREIGN KEY (bot_id) REFERENCES bot_config(bot_id) ON DELETE RESTRICT;
alter table public.novels add constraint "novels_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE SET NULL;
alter table public.novels add constraint "novels_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.profiles add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.purchases add constraint "purchases_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.stories add constraint "stories_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.story_chapter_versions add constraint "story_chapter_versions_chapter_id_fkey" FOREIGN KEY (chapter_id) REFERENCES story_chapters(id) ON DELETE CASCADE;
alter table public.story_chapters add constraint "story_chapters_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.story_sections add constraint "story_sections_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.story_series add constraint "story_series_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.story_versions add constraint "story_versions_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.story_versions add constraint "story_versions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.story_views add constraint "story_views_story_id_fkey" FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE;
alter table public.storyverse_ai_usage add constraint "storyverse_ai_usage_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.storyverse_subscriptions add constraint "storyverse_subscriptions_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.wallets add constraint "wallets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE INDEX stories_public_recent_idx ON public.stories USING btree (updated_at DESC) WHERE (published = true);
CREATE INDEX stories_owner_recent_idx ON public.stories USING btree (user_id, updated_at DESC);
CREATE INDEX ideas_recent_idx ON public.ideas USING btree (created_at DESC);
CREATE INDEX art_recent_idx ON public.art USING btree (created_at DESC);
CREATE INDEX bot_batches_novel_idx ON public.bot_batches USING btree (novel_id, started_at);
CREATE INDEX story_views_story_idx ON public.story_views USING btree (story_id, viewed_at DESC);
CREATE INDEX story_versions_owner_recent_idx ON public.story_versions USING btree (user_id, story_id, created_at DESC, id DESC);
CREATE INDEX collaboration_posts_forum_created_idx ON public.collaboration_posts USING btree (forum_id, created_at DESC);
CREATE INDEX collaboration_comments_post_created_idx ON public.collaboration_comments USING btree (post_id, created_at);
CREATE INDEX bot_budget_month_idx ON public.bot_budget_ledger USING btree (month_utc, bot_id);
CREATE UNIQUE INDEX story_chapters_story_number_uidx ON public.story_chapters USING btree (story_id, chapter_number);
CREATE INDEX stories_user_id_idx ON public.stories USING btree (user_id);
CREATE INDEX ideas_user_id_idx ON public.ideas USING btree (user_id);
CREATE INDEX art_user_id_idx ON public.art USING btree (user_id);
CREATE INDEX purchases_user_id_idx ON public.purchases USING btree (user_id);
CREATE INDEX story_chapters_story_order_idx ON public.story_chapters USING btree (story_id, chapter_number);
CREATE UNIQUE INDEX story_series_bot_key_unique ON public.story_series USING btree (bot_key) WHERE (bot_key IS NOT NULL);
CREATE INDEX story_chapter_versions_recent_idx ON public.story_chapter_versions USING btree (chapter_id, created_at DESC);
CREATE INDEX story_sections_story_type_idx ON public.story_sections USING btree (story_id, section_type);
CREATE INDEX novel_chapters_novel_idx ON public.novel_chapters USING btree (novel_id, chapter_index);
CREATE UNIQUE INDEX novels_one_active_per_bot ON public.novels USING btree (bot_id) WHERE ((status = 'active'::text) AND (deleted_at IS NULL));
CREATE INDEX novels_continuable_idx ON public.novels USING btree (user_id, genre, abandoned, updated_at DESC);
CREATE UNIQUE INDEX bot_batches_idempotency_uidx ON public.bot_batches USING btree (idempotency_key) WHERE (idempotency_key IS NOT NULL);
CREATE INDEX bot_batches_review_state_idx ON public.bot_batches USING btree (review_state, run_window DESC);
CREATE UNIQUE INDEX story_sections_story_type_key_uidx ON public.story_sections USING btree (story_id, section_type, section_key);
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
$function$
;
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
$function$
;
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
$function$
;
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
end $function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select exists (select 1 from public.admins where user_id = (select auth.uid())) $function$
;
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
end $function$
;
CREATE OR REPLACE FUNCTION public.reserve_storyverse_library_budget(p_amount numeric)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v boolean;
begin
 update public.library_ai_budget
 set reserved_usd=reserved_usd+p_amount, updated_at=now()
 where id=true and month_start=date_trunc('month',now())::date
 and spent_usd+reserved_usd+p_amount<=monthly_cap_usd
 returning true into v;
 return coalesce(v,false);
end; $function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.settle_storyverse_library_budget(p_reserved numeric, p_actual numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
 update public.library_ai_budget
 set reserved_usd=greatest(0,reserved_usd-p_reserved),
 spent_usd=spent_usd+greatest(0,p_actual),updated_at=now()
 where id=true and month_start=date_trunc('month',now())::date;
end; $function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.sv_add_purchase(p_session text, p_user uuid, p_pack text, p_credits integer, p_amount integer, p_currency text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare new_balance integer;
begin
  insert into public.purchases (stripe_session_id, user_id, pack, credits, amount, currency)
  values (p_session, p_user, p_pack, p_credits, p_amount, p_currency)
  on conflict do nothing;
  if not found then return null; end if;
  insert into public.wallets (user_id, balance) values (p_user, p_credits)
  on conflict (user_id) do update set balance = public.wallets.balance + p_credits, updated_at = now()
  returning balance into new_balance;
  return new_balance;
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_archive_chapter_version()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare next_version integer;
begin
  if new.body is distinct from old.body or new.title is distinct from old.title then
    select coalesce(max(version_number), 0) + 1 into next_version
      from public.story_chapter_versions where chapter_id = old.id;
    insert into public.story_chapter_versions(chapter_id, version_number, title, body, reason)
      values (old.id, next_version, old.title, old.body, 'auto-archive:pre-update');
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_bot_schedule_token()
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select decrypted_secret from vault.decrypted_secrets where name = 'bot_schedule_token' limit 1
$function$
;
CREATE OR REPLACE FUNCTION public.sv_capture_bot_writing(p_batch text, p_bot text, p_state jsonb)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'public'
AS $function$
  insert into bot_writing_store (batch_id, bot_id, story_title, chapter_number, chapter_title, kind, body)
  select p_batch, p_bot, p_state->>'title', (c->>'number')::int, c->>'title', 'passed_review', c->>'body'
  from jsonb_array_elements(case when jsonb_typeof(p_state->'written')='array' then p_state->'written' else '[]'::jsonb end) c
  where coalesce(c->>'body','') <> ''
  union all
  select p_batch, p_bot, p_state->>'title',
    (p_state->>'start_number')::int + case when jsonb_typeof(p_state->'written')='array' then jsonb_array_length(p_state->'written') else 0 end,
    null, 'unapproved_draft', p_state->>'draft'
  where coalesce(p_state->>'draft','') <> ''
  on conflict (batch_id, kind, body_hash) do nothing;
$function$
;
CREATE OR REPLACE FUNCTION public.sv_capture_bot_writing_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  begin
    perform sv_capture_bot_writing(new.batch_id::text, new.bot_id::text, new.working_state::jsonb);
  exception when others then
    raise warning 'bot writing capture failed: %', sqlerrm;
  end;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_get_bot_schedule_token()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault', 'auth'
AS $function$
declare token_value text;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'not authorized';
  end if;

  select decrypted_secret
    into token_value
  from vault.decrypted_secrets
  where lower(name) = 'bot_schedule_token'
  limit 1;

  if token_value is null or btrim(token_value) = '' then
    raise exception 'BOT_SCHEDULE_TOKEN is missing from Vault';
  end if;

  return btrim(token_value);
end
$function$
;
CREATE OR REPLACE FUNCTION public.sv_handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                         begin
                                                                                                                                                                                                                                           insert into public.profiles (id, name)
                                                                                                                                                                                                                                             values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(coalesce(new.email,''),'@',1), 'A creator'))
                                                                                                                                                                                                                                               on conflict (id) do nothing;
                                                                                                                                                                                                                                                 insert into public.wallets (user_id, balance)
                                                                                                                                                                                                                                                   values (new.id, 5)
                                                                                                                                                                                                                                                     on conflict (user_id) do nothing;
                                                                                                                                                                                                                                                       return new;
                                                                                                                                                                                                                                                       end;
                                                                                                                                                                                                                                                       $function$
;
CREATE OR REPLACE FUNCTION public.sv_keep_three_story_versions()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
begin
  perform 1
  from public.stories s
  where s.id = new.story_id and s.user_id = new.user_id
  for update;

  if not found then
    raise exception 'Story version owner does not match story owner';
  end if;

  delete from public.story_versions v
  where v.story_id = new.story_id
    and v.id not in (
      select keep.id
      from public.story_versions keep
      where keep.story_id = new.story_id
      order by keep.created_at desc, keep.id desc
      limit 3
    );
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sv_log_view(p_story bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from stories where id = p_story and (published or user_id = uid)) then return; end if;
  if uid is not null and exists (select 1 from story_views where story_id = p_story and viewer = uid and viewed_at > now() - interval '30 minutes') then return; end if;
  insert into story_views (story_id, viewer) values (p_story, uid);
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_new_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.wallets (user_id, balance) values (new.id, 5) on conflict do nothing;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_publish_story_if_approved(p_story_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare gate jsonb; assembled text;
begin
  gate := public.sv_story_publish_gate(p_story_id);
  if not (gate->>'publishable')::boolean then
    return jsonb_build_object('published', false, 'gate', gate);
  end if;
  select string_agg(body, E'\n\n' order by chapter_number)
    into assembled from public.story_chapters where story_id = p_story_id;
  update public.stories set published = true, body = assembled, edited_body = assembled
    where id = p_story_id;
  return jsonb_build_object('published', true, 'gate', gate);
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_refund_credit(p_user uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                                   declare v_balance integer;
                                                                                                                                                                                                                                                                   begin
                                                                                                                                                                                                                                                                     update public.wallets set balance = balance + 1, updated_at = now()
                                                                                                                                                                                                                                                                       where user_id = p_user
                                                                                                                                                                                                                                                                         returning balance into v_balance;
                                                                                                                                                                                                                                                                           return v_balance;
                                                                                                                                                                                                                                                                           end;
                                                                                                                                                                                                                                                                           $function$
;
CREATE OR REPLACE FUNCTION public.sv_refund_plus_credit(p_user uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_used integer;
  v_start timestamptz;
  v_status text;
begin
  select status, current_period_start
    into v_status, v_start
  from public.storyverse_subscriptions
  where user_id = p_user;

  if v_status = 'beta' then
    v_start := date_trunc('month', now());
  end if;

  update public.storyverse_ai_usage
  set used = greatest(0, used - 1)
  where user_id = p_user and period_start = v_start
  returning used into v_used;

  return coalesce(v_used, 0);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sv_reward_creator()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.published and not coalesce(new.ai_generated, false)
     and length(coalesce(new.body, '')) >= 2000
     and not exists (select 1 from creator_rewards where story_id = new.id)
     and (select count(*) from creator_rewards where user_id = new.user_id and created_at > now() - interval '1 day') < 3 then
    insert into creator_rewards (story_id, user_id, credits) values (new.id, new.user_id, 2);
    update wallets set balance = balance + 2, updated_at = now() where user_id = new.user_id;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.sv_spend_credit(p_user uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
                                                                                                                                                                                                                                                           declare v_balance integer;
                                                                                                                                                                                                                                                           begin
                                                                                                                                                                                                                                                             update public.wallets set balance = balance - 1, updated_at = now()
                                                                                                                                                                                                                                                               where user_id = p_user and balance > 0
                                                                                                                                                                                                                                                                 returning balance into v_balance;
                                                                                                                                                                                                                                                                   return v_balance;
                                                                                                                                                                                                                                                                   end;
                                                                                                                                                                                                                                                                   $function$
;
CREATE OR REPLACE FUNCTION public.sv_spend_plus_credit(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_status text;
  v_start timestamptz;
  v_end timestamptz;
  v_used integer;
begin
  select status, current_period_start, current_period_end
    into v_status, v_start, v_end
  from public.storyverse_subscriptions
  where user_id = p_user;

  if v_status = 'beta' then
    v_start := date_trunc('month', now());
  elsif v_status not in ('active','trialing') or v_end is null or v_end <= now() then
    return jsonb_build_object('member', false, 'allowed', false, 'remaining', 0);
  end if;

  insert into public.storyverse_ai_usage(user_id, period_start, used)
  values (p_user, v_start, 1)
  on conflict (user_id) do update
    set period_start = excluded.period_start,
        used = case
          when public.storyverse_ai_usage.period_start <> excluded.period_start then 1
          else public.storyverse_ai_usage.used + 1
        end
    where public.storyverse_ai_usage.period_start <> excluded.period_start
       or public.storyverse_ai_usage.used < 100
  returning used into v_used;

  if v_used is null then
    select used into v_used from public.storyverse_ai_usage where user_id = p_user;
    return jsonb_build_object('member', true, 'allowed', false,
      'remaining', greatest(0, 100 - v_used));
  end if;

  return jsonb_build_object('member', true, 'allowed', true,
    'remaining', greatest(0, 100 - v_used));
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sv_story_publish_gate(p_story_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  total integer;
  approved_count integer;
  unreviewed integer;
  errored integer;
  reasons text[] := '{}';
begin
  select count(*),
         count(*) filter (where approved),
         count(*) filter (where reviewed_at is null),
         count(*) filter (where review_error is not null)
    into total, approved_count, unreviewed, errored
  from public.story_chapters
  where story_id = p_story_id;

  if total < 3 then
    reasons := array_append(reasons, format('incomplete batch: %s of at least 3 chapters present', total));
  end if;
  if unreviewed > 0 then
    reasons := array_append(reasons, format('%s chapter(s) never reviewed', unreviewed));
  end if;
  if errored > 0 then
    reasons := array_append(reasons, format('%s chapter(s) have failed review calls', errored));
  end if;
  if approved_count < total then
    reasons := array_append(reasons, format('%s of %s chapter(s) approved', approved_count, total));
  end if;

  return jsonb_build_object(
    'publishable',
    total >= 3 and approved_count = total and unreviewed = 0 and errored = 0,
    'chapters', total,
    'approved', approved_count,
    'reasons', to_jsonb(reasons)
  );
end
$function$
;
CREATE OR REPLACE FUNCTION public.sv_sync_story_versions()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    new.original_body := coalesce(nullif(new.original_body, ''), new.body, '');
    new.edited_body := coalesce(nullif(new.edited_body, ''), new.body, '');
    new.body := new.edited_body;
  else
    if new.edited_body is distinct from old.edited_body then
      new.body := coalesce(new.edited_body, '');
    elsif new.body is distinct from old.body then
      new.edited_body := coalesce(new.body, '');
    end if;
    if new.original_body is null then
      new.original_body := coalesce(old.original_body, old.body, '');
    end if;
  end if;
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sv_update_chapter_word_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  new.word_count := case
    when length(trim(coalesce(new.body, ''))) = 0 then 0
    else array_length(regexp_split_to_array(trim(new.body), E'\\s+'), 1)
  end;
  new.updated_at := now();
  return new;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.sync_novel_to_stories()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  n public.novels%rowtype;
  state_row public.novel_story_sync_state%rowtype;
  next_body text;
  current_body text;
begin
  select * into n
  from public.novels
  where novel_id = new.novel_id;

  if not found or n.deleted_at is not null or n.story_id is null then
    return new;
  end if;

  select * into state_row
  from public.novel_story_sync_state
  where novel_id = n.novel_id
    and story_id = n.story_id;

  -- No verified baseline means we must not guess which library story to edit.
  if not found then
    return new;
  end if;

  select s.body into current_body
  from public.stories s
  where s.id = state_row.story_id
    and s.ai_generated = true;

  if not found then
    return new;
  end if;

  -- A body that differs from our last sync is treated as a human edit.
  -- Leave it intact; do not replace it or its original/edited snapshots.
  if current_body is distinct from state_row.last_synced_body then
    return new;
  end if;

  select coalesce(string_agg(
    coalesce(c.title, '') || E'\n\n' || c.content,
    E'\n\n* * *\n\n' order by c.chapter_index
  ), '')
  into next_body
  from public.novel_chapters c
  where c.novel_id = n.novel_id;

  update public.stories
  set body = next_body,
      updated_at = now()
  where id = state_row.story_id
    and body is not distinct from state_row.last_synced_body;

  if found then
    update public.novel_story_sync_state
    set last_synced_body = next_body,
        synced_at = now()
    where novel_id = n.novel_id;
  end if;

  return new;
end;
$function$
;
create view public.sv_chapter_provenance as  SELECT c.id AS chapter_id,
    c.story_id,
    c.chapter_number,
    s.title AS story_title,
    c.title AS chapter_title,
    c.bot_id,
    c.writer_bot,
    c.reviewer_bots,
    c.review_score,
    c.reviewed_at,
    c.approved,
    c.approved_at,
    c.review_error,
    c.word_count,
    c.rewrite_count,
    ( SELECT count(*) AS count
           FROM story_chapter_versions v
          WHERE (v.chapter_id = c.id)) AS version_count
   FROM (story_chapters c
     JOIN stories s ON ((s.id = c.story_id)))
  WHERE (c.bot_id IS NOT NULL);
revoke all on table public.sv_chapter_provenance from public,anon,authenticated,service_role;
grant select, truncate, references, trigger, maintain on table public.sv_chapter_provenance to service_role;
create view public.sv_bot_daily_progress as  SELECT bot_id,
    (date_trunc('day'::text, created_at))::date AS day,
    count(*) AS chapters,
    COALESCE(sum(word_count), (0)::bigint) AS words,
    COALESCE(sum(word_count) FILTER (WHERE approved), (0)::bigint) AS approved_words,
    6000 AS daily_target
   FROM story_chapters c
  WHERE ((bot_id IS NOT NULL) AND (created_at >= (now() - '30 days'::interval)))
  GROUP BY bot_id, ((date_trunc('day'::text, created_at))::date);
revoke all on table public.sv_bot_daily_progress from public,anon,authenticated,service_role;
grant select, truncate, references, trigger, maintain on table public.sv_bot_daily_progress to service_role;
create view public.bot_store_dark_fantasy with (security_invoker=true) as  SELECT id,
    batch_id,
    bot_id,
    story_title,
    chapter_number,
    chapter_title,
    kind,
    body,
    body_hash,
    created_at
   FROM bot_writing_store
  WHERE (bot_id = 'dark_fantasy'::text);
revoke all on table public.bot_store_dark_fantasy from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_store_dark_fantasy to service_role;
create view public.bot_store_romance with (security_invoker=true) as  SELECT id,
    batch_id,
    bot_id,
    story_title,
    chapter_number,
    chapter_title,
    kind,
    body,
    body_hash,
    created_at
   FROM bot_writing_store
  WHERE (bot_id = 'contemporary_romance'::text);
revoke all on table public.bot_store_romance from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_store_romance to service_role;
CREATE TRIGGER sv_on_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION sv_new_wallet();
CREATE TRIGGER sv_sync_story_versions BEFORE INSERT OR UPDATE ON public.stories FOR EACH ROW EXECUTE FUNCTION sv_sync_story_versions();
CREATE TRIGGER sv_reward_creator AFTER INSERT OR UPDATE OF published, body ON public.stories FOR EACH ROW EXECUTE FUNCTION sv_reward_creator();
CREATE TRIGGER sv_keep_three_story_versions AFTER INSERT ON public.story_versions FOR EACH ROW EXECUTE FUNCTION sv_keep_three_story_versions();
CREATE TRIGGER sv_chapter_word_count BEFORE INSERT OR UPDATE OF body, title, status ON public.story_chapters FOR EACH ROW EXECUTE FUNCTION sv_update_chapter_word_count();
CREATE TRIGGER sv_on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION sv_handle_new_user();
CREATE TRIGGER trg_sync_novel_to_stories AFTER INSERT OR UPDATE OF title, content ON public.novel_chapters FOR EACH ROW EXECUTE FUNCTION sync_novel_to_stories();
CREATE TRIGGER sv_archive_chapter_version_trg BEFORE UPDATE ON public.story_chapters FOR EACH ROW EXECUTE FUNCTION sv_archive_chapter_version();
CREATE TRIGGER sv_capture_bot_writing AFTER INSERT OR UPDATE OF working_state ON public.bot_batches FOR EACH ROW EXECUTE FUNCTION sv_capture_bot_writing_trigger();
alter table public.admins enable row level security;
revoke all on table public.admins from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.admins to service_role;
grant select on table public.admins to authenticated;
alter table public.ai_spend enable row level security;
revoke all on table public.ai_spend from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.ai_spend to service_role;
alter table public.art enable row level security;
revoke all on table public.art from public,anon,authenticated,service_role;
grant select, maintain on table public.art to anon;
grant insert, select, update, delete, maintain on table public.art to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.art to service_role;
alter table public.bot_batches enable row level security;
revoke all on table public.bot_batches from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_batches to anon;
grant select, truncate, references, trigger, maintain on table public.bot_batches to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bot_batches to service_role;
alter table public.bot_budget_ledger enable row level security;
revoke all on table public.bot_budget_ledger from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_budget_ledger to anon;
grant truncate, references, trigger, maintain on table public.bot_budget_ledger to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bot_budget_ledger to service_role;
alter table public.bot_config enable row level security;
revoke all on table public.bot_config from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_config to anon;
grant truncate, references, trigger, maintain on table public.bot_config to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bot_config to service_role;
alter table public.bot_daily_words enable row level security;
revoke all on table public.bot_daily_words from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_daily_words to anon;
grant truncate, references, trigger, maintain on table public.bot_daily_words to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.bot_daily_words to service_role;
alter table public.bot_writing_store enable row level security;
revoke all on table public.bot_writing_store from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.bot_writing_store to service_role;
alter table public.coin_transactions enable row level security;
revoke all on table public.coin_transactions from public,anon,authenticated,service_role;
grant select, truncate, references, trigger, maintain on table public.coin_transactions to authenticated;
grant truncate, references, trigger, maintain on table public.coin_transactions to service_role;
alter table public.collaboration_comments enable row level security;
revoke all on table public.collaboration_comments from public,anon,authenticated,service_role;
grant select, truncate, references, trigger, maintain on table public.collaboration_comments to anon;
grant insert, select, delete, truncate, references, trigger, maintain on table public.collaboration_comments to authenticated;
grant truncate, references, trigger, maintain on table public.collaboration_comments to service_role;
alter table public.collaboration_forums enable row level security;
revoke all on table public.collaboration_forums from public,anon,authenticated,service_role;
grant select, truncate, references, trigger, maintain on table public.collaboration_forums to anon;
grant select, truncate, references, trigger, maintain on table public.collaboration_forums to authenticated;
grant truncate, references, trigger, maintain on table public.collaboration_forums to service_role;
alter table public.collaboration_posts enable row level security;
revoke all on table public.collaboration_posts from public,anon,authenticated,service_role;
grant select, truncate, references, trigger, maintain on table public.collaboration_posts to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.collaboration_posts to authenticated;
grant truncate, references, trigger, maintain on table public.collaboration_posts to service_role;
alter table public.creator_rewards enable row level security;
revoke all on table public.creator_rewards from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.creator_rewards to anon;
grant select, truncate, references, trigger, maintain on table public.creator_rewards to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.creator_rewards to service_role;
alter table public.ideas enable row level security;
revoke all on table public.ideas from public,anon,authenticated,service_role;
grant select, maintain on table public.ideas to anon;
grant insert, select, update, delete, maintain on table public.ideas to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.ideas to service_role;
alter table public.library_ai_budget enable row level security;
revoke all on table public.library_ai_budget from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.library_ai_budget to anon;
grant truncate, references, trigger, maintain on table public.library_ai_budget to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.library_ai_budget to service_role;
alter table public.novel_chapter_versions enable row level security;
revoke all on table public.novel_chapter_versions from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.novel_chapter_versions to anon;
grant truncate, references, trigger, maintain on table public.novel_chapter_versions to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.novel_chapter_versions to service_role;
alter table public.novel_chapters enable row level security;
revoke all on table public.novel_chapters from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.novel_chapters to service_role;
alter table public.novel_state enable row level security;
revoke all on table public.novel_state from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.novel_state to anon;
grant truncate, references, trigger, maintain on table public.novel_state to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.novel_state to service_role;
alter table public.novel_story_sync_state enable row level security;
revoke all on table public.novel_story_sync_state from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.novel_story_sync_state to service_role;
alter table public.novels enable row level security;
revoke all on table public.novels from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.novels to anon;
grant truncate, references, trigger, maintain on table public.novels to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.novels to service_role;
alter table public.profiles enable row level security;
revoke all on table public.profiles from public,anon,authenticated,service_role;
grant select, maintain on table public.profiles to anon;
grant insert, select, update, delete, maintain on table public.profiles to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.profiles to service_role;
alter table public.purchases enable row level security;
revoke all on table public.purchases from public,anon,authenticated,service_role;
grant select, maintain on table public.purchases to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.purchases to service_role;
alter table public.stories enable row level security;
revoke all on table public.stories from public,anon,authenticated,service_role;
grant select, maintain on table public.stories to anon;
grant insert, select, update, delete, maintain on table public.stories to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.stories to service_role;
alter table public.story_chapter_versions enable row level security;
revoke all on table public.story_chapter_versions from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.story_chapter_versions to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.story_chapter_versions to authenticated;
grant truncate, references, trigger, maintain on table public.story_chapter_versions to service_role;
alter table public.story_chapters enable row level security;
revoke all on table public.story_chapters from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.story_chapters to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.story_chapters to authenticated;
grant truncate, references, trigger, maintain on table public.story_chapters to service_role;
alter table public.story_sections enable row level security;
revoke all on table public.story_sections from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.story_sections to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.story_sections to authenticated;
grant truncate, references, trigger, maintain on table public.story_sections to service_role;
alter table public.story_series enable row level security;
revoke all on table public.story_series from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.story_series to anon;
grant truncate, references, trigger, maintain on table public.story_series to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.story_series to service_role;
alter table public.story_versions enable row level security;
revoke all on table public.story_versions from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.story_versions to service_role;
grant insert, select on table public.story_versions to authenticated;
alter table public.story_views enable row level security;
revoke all on table public.story_views from public,anon,authenticated,service_role;
grant truncate, references, trigger, maintain on table public.story_views to anon;
grant select, truncate, references, trigger, maintain on table public.story_views to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.story_views to service_role;
alter table public.storyverse_ai_usage enable row level security;
revoke all on table public.storyverse_ai_usage from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.storyverse_ai_usage to service_role;
alter table public.storyverse_billing_events enable row level security;
revoke all on table public.storyverse_billing_events from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.storyverse_billing_events to service_role;
alter table public.storyverse_subscriptions enable row level security;
revoke all on table public.storyverse_subscriptions from public,anon,authenticated,service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.storyverse_subscriptions to service_role;
grant select on table public.storyverse_subscriptions to authenticated;
alter table public.wallets enable row level security;
revoke all on table public.wallets from public,anon,authenticated,service_role;
grant maintain on table public.wallets to anon;
grant select, maintain on table public.wallets to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.wallets to service_role;
revoke all on function public.sv_spend_plus_credit(uuid) from public,anon,authenticated,service_role;
grant execute on function public.sv_spend_plus_credit(uuid) to service_role;
revoke all on function public.reserve_storyverse_library_budget(numeric) from public,anon,authenticated,service_role;
grant execute on function public.reserve_storyverse_library_budget(numeric) to service_role;
revoke all on function public.sv_add_purchase(text,uuid,text,integer,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.sv_add_purchase(text,uuid,text,integer,integer,text) to service_role;
revoke all on function public.sv_refund_credit(uuid) from public,anon,authenticated,service_role;
grant execute on function public.sv_refund_credit(uuid) to service_role;
revoke all on function public.sv_handle_new_user() from public,anon,authenticated,service_role;
revoke all on function public.sv_story_publish_gate(bigint) from public,anon,authenticated,service_role;
grant execute on function public.sv_story_publish_gate(bigint) to service_role;
revoke all on function public.sv_capture_bot_writing(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.sv_capture_bot_writing(text,text,jsonb) to service_role;
revoke all on function public.sv_get_bot_schedule_token() from public,anon,authenticated,service_role;
grant execute on function public.sv_get_bot_schedule_token() to service_role;
revoke all on function public.sv_bot_schedule_token() from public,anon,authenticated,service_role;
grant execute on function public.sv_bot_schedule_token() to service_role;
revoke all on function public.settle_storyverse_library_budget(numeric,numeric) from public,anon,authenticated,service_role;
grant execute on function public.settle_storyverse_library_budget(numeric,numeric) to service_role;
revoke all on function public.save_story_with_versions(text,text,text,boolean,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_story_with_versions(text,text,text,boolean,uuid,jsonb,jsonb) to service_role;
revoke all on function public.sv_log_view(bigint) from public,anon,authenticated,service_role;
grant execute on function public.sv_log_view(bigint) to anon;
grant execute on function public.sv_log_view(bigint) to authenticated;
revoke all on function public.sv_activate_beta_plus() from public,anon,authenticated,service_role;
grant execute on function public.sv_activate_beta_plus() to authenticated;
revoke all on function public.append_story_bot_batch(bigint,text,text,text,uuid,text,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.append_story_bot_batch(bigint,text,text,text,uuid,text,text,jsonb,jsonb) to service_role;
revoke all on function public.sv_publish_story_if_approved(bigint) from public,anon,authenticated,service_role;
grant execute on function public.sv_publish_story_if_approved(bigint) to service_role;
revoke all on function public.is_admin() from public,anon,authenticated,service_role;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.claim_story_bot_batch(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.claim_story_bot_batch(uuid,integer) to service_role;
revoke all on function public.reject_story_bot_batch(uuid) from public,anon,authenticated,service_role;
grant execute on function public.reject_story_bot_batch(uuid) to service_role;
revoke all on function public.admin_adjust_credits(uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.admin_adjust_credits(uuid,integer,text) to authenticated;
revoke all on function public.sv_new_wallet() from public,anon,authenticated,service_role;
revoke all on function public.sync_novel_to_stories() from public,anon,authenticated,service_role;
revoke all on function public.sv_keep_three_story_versions() from public,anon,authenticated,service_role;
revoke all on function public.sv_refund_plus_credit(uuid) from public,anon,authenticated,service_role;
grant execute on function public.sv_refund_plus_credit(uuid) to service_role;
revoke all on function public.sv_spend_credit(uuid) from public,anon,authenticated,service_role;
grant execute on function public.sv_spend_credit(uuid) to service_role;
revoke all on function public.sv_reward_creator() from public,anon,authenticated,service_role;
revoke all on function public.sv_archive_chapter_version() from public,anon,authenticated,service_role;
revoke all on function public.append_story_with_versions(bigint,text,text,text,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.append_story_with_versions(bigint,text,text,text,uuid,jsonb,jsonb) to service_role;
revoke all on function public.approve_story_bot_batch(uuid) from public,anon,authenticated,service_role;
grant execute on function public.approve_story_bot_batch(uuid) to service_role;
revoke all on sequence public.story_views_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.story_views_id_seq to authenticated;
revoke all on sequence public.story_versions_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.story_versions_id_seq to authenticated;
revoke all on sequence public.collaboration_forums_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.collaboration_forums_id_seq to authenticated;
revoke all on sequence public.collaboration_posts_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.collaboration_posts_id_seq to authenticated;
revoke all on sequence public.collaboration_comments_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.collaboration_comments_id_seq to authenticated;
revoke all on sequence public.stories_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.stories_id_seq to authenticated;
revoke all on sequence public.art_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.art_id_seq to authenticated;
revoke all on sequence public.ideas_id_seq from public,anon,authenticated,service_role;
grant select, usage on sequence public.ideas_id_seq to authenticated;
create policy "profiles are public" on public.profiles for SELECT to public using (true);
create policy "make own profile" on public.profiles for INSERT to public with check ((( SELECT auth.uid() AS uid) = id));
create policy "Users can read their own StoryVerse membership" on public.storyverse_subscriptions for SELECT to authenticated using ((auth.uid() = user_id));
create policy "read published or own" on public.stories for SELECT to public using ((published OR (( SELECT auth.uid() AS uid) = user_id)));
create policy "write own stories" on public.stories for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Profiles are publicly readable" on public.profiles for SELECT to anon,authenticated using (true);
create policy "Creators can insert their profile" on public.profiles for INSERT to authenticated with check ((auth.uid() = id));
create policy "Creators can update their profile" on public.profiles for UPDATE to authenticated using ((auth.uid() = id)) with check ((auth.uid() = id));
create policy "delete own stories" on public.stories for DELETE to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "ideas are public" on public.ideas for SELECT to public using (true);
create policy "post own ideas" on public.ideas for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "delete own ideas" on public.ideas for DELETE to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "art is public" on public.art for SELECT to public using (true);
create policy "post own art" on public.art for INSERT to public with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "delete own art" on public.art for DELETE to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "upload own art images" on storage.objects for INSERT to authenticated with check (((bucket_id = 'art'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "delete own art images" on storage.objects for DELETE to authenticated using (((bucket_id = 'art'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "read own wallet" on public.wallets for SELECT to public using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Published stories and own drafts are readable" on public.stories for SELECT to anon,authenticated using (((published = true) OR (auth.uid() = user_id)));
create policy "edit own stories" on public.stories for UPDATE to public using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Creators can create stories" on public.stories for INSERT to authenticated with check ((auth.uid() = user_id));
create policy "edit own profile" on public.profiles for UPDATE to public using ((( SELECT auth.uid() AS uid) = id)) with check ((( SELECT auth.uid() AS uid) = id));
create policy "see own admin row" on public.admins for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "admin all stories" on public.stories for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "admin all profiles" on public.profiles for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "admin all ideas" on public.ideas for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "admin all art" on public.art for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "admin all wallets" on public.wallets for ALL to authenticated using (( SELECT is_admin() AS is_admin)) with check (( SELECT is_admin() AS is_admin));
create policy "Creators can update own stories" on public.stories for UPDATE to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Creators can delete own stories" on public.stories for DELETE to authenticated using ((auth.uid() = user_id));
create policy "Suggestions are publicly readable" on public.ideas for SELECT to anon,authenticated using (true);
create policy "admin delete any art image" on storage.objects for DELETE to authenticated using (((bucket_id = 'art'::text) AND ( SELECT is_admin() AS is_admin)));
create policy "Signed-in creators can post suggestions" on public.ideas for INSERT to authenticated with check ((auth.uid() = user_id));
create policy "admin read memberships" on public.storyverse_subscriptions for SELECT to authenticated using (( SELECT is_admin() AS is_admin));
create policy "Creators can delete own suggestions" on public.ideas for DELETE to authenticated using ((auth.uid() = user_id));
create policy "Artwork is publicly readable" on public.art for SELECT to anon,authenticated using (true);
create policy "Creators can upload artwork records" on public.art for INSERT to authenticated with check ((auth.uid() = user_id));
create policy "Creators can delete own artwork records" on public.art for DELETE to authenticated using ((auth.uid() = user_id));
create policy "Collaboration forums are publicly readable" on public.collaboration_forums for SELECT to anon,authenticated using (true);
create policy "Collaboration posts are publicly readable" on public.collaboration_posts for SELECT to anon,authenticated using (true);
create policy "Signed-in creators can create collaboration posts" on public.collaboration_posts for INSERT to authenticated with check ((auth.uid() = user_id));
create policy "Creators can read own wallet" on public.wallets for SELECT to authenticated using ((auth.uid() = user_id));
create policy "Artwork images are publicly readable" on storage.objects for SELECT to public using ((bucket_id = 'art'::text));
create policy "Creators upload artwork to their own folder" on storage.objects for INSERT to authenticated with check (((bucket_id = 'art'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "Creators update artwork in their own folder" on storage.objects for UPDATE to authenticated using (((bucket_id = 'art'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))) with check (((bucket_id = 'art'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "Creators delete artwork in their own folder" on storage.objects for DELETE to authenticated using (((bucket_id = 'art'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "users read own novels" on public.novels for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "users read own bot batches" on public.bot_batches for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM novels n
  WHERE ((n.novel_id = bot_batches.novel_id) AND (n.user_id = ( SELECT auth.uid() AS uid))))));
create policy "admin reads views" on public.story_views for SELECT to authenticated using (( SELECT is_admin() AS is_admin));
create policy "read own rewards" on public.creator_rewards for SELECT to authenticated using (((( SELECT auth.uid() AS uid) = user_id) OR ( SELECT is_admin() AS is_admin)));
create policy "Authors read their story versions" on public.story_versions for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Authors create their story versions" on public.story_versions for INSERT to authenticated with check (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_versions.story_id) AND (s.user_id = ( SELECT auth.uid() AS uid)))))));
create policy "read own purchases" on public.purchases for SELECT to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
create policy "admin read purchases" on public.purchases for SELECT to authenticated using (( SELECT is_admin() AS is_admin));
create policy "Creators can edit own collaboration posts" on public.collaboration_posts for UPDATE to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Creators can delete own collaboration posts" on public.collaboration_posts for DELETE to authenticated using ((auth.uid() = user_id));
create policy "Collaboration comments are publicly readable" on public.collaboration_comments for SELECT to anon,authenticated using (true);
create policy "Signed-in creators can comment" on public.collaboration_comments for INSERT to authenticated with check ((auth.uid() = user_id));
create policy "Creators can delete own collaboration comments" on public.collaboration_comments for DELETE to authenticated using ((auth.uid() = user_id));
create policy "Creators can read views for own stories" on public.story_views for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_views.story_id) AND (s.user_id = auth.uid())))) OR ( SELECT is_admin() AS is_admin)));
create policy "Owners manage their story chapters" on public.story_chapters for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_chapters.story_id) AND (s.user_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_chapters.story_id) AND (s.user_id = ( SELECT auth.uid() AS uid))))));
create policy "Owners manage their story sections" on public.story_sections for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_sections.story_id) AND (s.user_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM stories s
  WHERE ((s.id = story_sections.story_id) AND (s.user_id = ( SELECT auth.uid() AS uid))))));
create policy "Owners manage their chapter versions" on public.story_chapter_versions for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM (story_chapters c
     JOIN stories s ON ((s.id = c.story_id)))
  WHERE ((c.id = story_chapter_versions.chapter_id) AND (s.user_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM (story_chapters c
     JOIN stories s ON ((s.id = c.story_id)))
  WHERE ((c.id = story_chapter_versions.chapter_id) AND (s.user_id = ( SELECT auth.uid() AS uid))))));
create policy "Admins read coin transactions" on public.coin_transactions for SELECT to authenticated using (( SELECT is_admin() AS is_admin));
create policy "bot_batches_owner_read" on public.bot_batches for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM novels n
  WHERE ((n.novel_id = bot_batches.novel_id) AND (n.user_id = ( SELECT auth.uid() AS uid))))));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('narrations','narrations',false,26214400,'{audio/mpeg}'),('art','art',true,5242880,'{image/jpeg,image/png,image/webp,image/gif}') on conflict do nothing;
insert into public.collaboration_forums(slug,title,description) values
 ('story-ideas','Story Ideas','Share premises, plot twists, and story prompts.'),
 ('character-workshop','Character Workshop','Build memorable heroes, villains, and supporting casts.'),
 ('worldbuilding','Worldbuilding','Develop settings, maps, cultures, and lore.'),
 ('art-and-covers','Art & Covers','Find artists and collaborate on visual projects.'),
 ('co-writing','Co-writing Projects','Find writing partners and plan shared projects.');
notify pgrst,'reload schema';
