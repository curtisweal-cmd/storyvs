# StoryVerse — fixes to apply

Three changes, each verified against the live database on 22 December 2026. **None can be applied from
the connection that read the database — that connection is read-only.** Each needs the Supabase SQL
editor or a function deploy.

---

## Fix 1 — the retired model name

**What is wrong.** Two batches died with:

```
Gemini 404: models/gemini-2.5-flash is no longer available to new users.
Please update your code to use models/gemini-3.5-flash-lite
```

The provider named the replacement in its own error. This is configuration, not load, and it will fail
every time until changed.

**Where it is.** Not in `index.html` — a search of the frontend finds only a provider dropdown, never a
model string. It is a Supabase secret or a constant in `story-review` / `story-bot`.

**To fix.** In Supabase → Project Settings → Edge Functions → Secrets, set:

```
AI_MODEL               = gemini-3.5-flash-lite
GEMINI_MODEL           = gemini-3.5-flash-lite
GEMINI_FALLBACK_MODELS = gemini-3.5-flash-lite,gemini-3.5-flash
```

If the name is hard-coded in the deployed function rather than read from a secret, it has to be edited in
the function source and redeployed. Confirm which before changing anything.

**Verify before and after.**

```sql
select batch_id, left(blocked_reason, 160) as reason
from bot_batches
where blocked_reason ilike '%no longer available%'
order by started_at desc;
```

After the change, one hand-run batch should show no `404` in its reason.

---

## Fix 2 — the genre lock has no column

**What is wrong.** The agreed rule is one genre per novel, locked for the book, changeable only at a book
boundary. `public.novels` has a `genre` text column but nothing that freezes it. So nothing enforces the
rule — a later run can overwrite the genre of a book already in progress.

**The columns, read from the live table:**

```
novel_id · bot_id · title · status · created_at · updated_at · deleted_at
story_id · user_id · genre · planned_chapters · last_batch_id · last_written_at
status_detail · abandoned
```

**The migration:**

```sql
begin;

alter table public.novels
  add column if not exists genre_locked_at timestamptz,
  add column if not exists genre_locked_by text;

comment on column public.novels.genre_locked_at is
  'When the genre was frozen for this book. Set when the first chapter is written. A novel with this '
  'set may not change genre except at a book boundary.';
comment on column public.novels.genre_locked_by is
  'Which bot locked the genre.';

-- Lock the genre of every novel that already has chapters, because those books are in progress.
update public.novels n
   set genre_locked_at = coalesce(n.genre_locked_at, now()),
       genre_locked_by = coalesce(n.genre_locked_by, n.bot_id)
 where n.genre_locked_at is null
   and exists (select 1 from public.novel_chapters c where c.novel_id = n.novel_id);

-- Refuse a genre change on a locked novel.
create or replace function public.sv_guard_novel_genre() returns trigger
language plpgsql
set search_path to 'pg_catalog','public'
as $$
begin
  if tg_op = 'UPDATE'
     and new.genre is distinct from old.genre
     and old.genre_locked_at is not null then
    raise exception
      'Novel % has its genre locked to "%" — a genre may only change at a book boundary',
      old.novel_id, old.genre;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_novel_genre on public.novels;
create trigger trg_guard_novel_genre
before update of genre on public.novels
for each row execute function public.sv_guard_novel_genre();

commit;
```

**Verify:**

```sql
select n.title, n.genre, n.genre_locked_at, n.abandoned,
       (select count(*) from novel_chapters c where c.novel_id = n.novel_id) as chapters
from novels n order by n.title;
```

The two in-progress novels — Echoes of the Skyline and The Gloamspire Covenant — should come back locked.
The Gate 1 test novel may stay unlocked, since it is a test.

---

## Fix 3 — Gemini 503s park whole runs

**What is wrong.** Five batches stopped because the pinned review provider was busy:

```
plan review unavailable: All AI providers failed:
gemini 503: This model is currently experiencing high demand.
```

Plan review is pinned to Gemini by design — a review recorded as Gemini's must have run on Gemini. So
when Gemini is busy, the run parks. The retry backoff committed at `c971af6b` addresses it: three attempts
at 5, 10 and 20 seconds instead of roughly 1.2 and 2.4.

**Where it goes.** `_shared/ai.ts` in the deployed function set.

**And one thing the live data supports.** The wall-clock failure shows runs need more than 150 seconds.
The schedule timeout is already raised to 300000 ms; the resumable checkpointing in
`story-bot-owner-approval.md` is what stops a long run losing its work when it is cut off.

---

## What was checked and is not a fault

**`sv_log_view(p_story bigint)`** is flagged by the Supabase linter as anon-executable `SECURITY DEFINER`.
Read its body:

```sql
if not exists (select 1 from stories where id = p_story and (published or user_id = uid)) then return; end if;
if uid is not null and exists (select 1 from story_views where story_id = p_story and viewer = uid
    and viewed_at > now() - interval '30 minutes') then return; end if;
insert into story_views (story_id, viewer) values (p_story, uid);
```

It returns early unless the story is published or yours, deduplicates within 30 minutes, and inserts a view
row. It is a page-view counter, and `anon` legitimately needs it. **Leave it.**

**`is_admin()`** is executable by `authenticated` and returns a boolean. Leave it.

**21 tables with RLS enabled and no policies** — for internal tables (`bot_batches`, `novels`,
`novel_chapters`, `ai_spend`, the backups) that means denied to every client role, which is correct.
**Leave them.**

## Genuinely worth doing, separately

- **Leaked-password protection is disabled** in Supabase Auth. One switch: Authentication → Providers →
  Password security.
- **`pg_net` is installed in the `public` schema.** Move it to another schema.

Neither blocks the bots.

---

*Written from a read-only inspection of the live project. Nothing here has been applied.*
