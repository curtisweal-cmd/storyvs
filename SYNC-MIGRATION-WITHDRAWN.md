# Manuscript/chapter sync migration — withdrawn

`supabase/migrations/202612220001_manuscript_chapter_sync.sql` **must not be applied as written.**
This note supersedes it. The migration file stays in place for review, not for execution.

---

## 1. Why it is withdrawn

Two faults, both found before any write.

**The schema was wrong.** The migration used `novel_chapters.story_id`. Production links these
records as `novels.story_id → stories.id` and `novel_chapters.novel_id → novels.novel_id`. There is
no `stories.novel_id` column. The first inspection query failed safely because of it.

**The direction of truth was wrong.** The migration treated `stories.body` as a projection of
`novel_chapters` — it would rebuild the manuscript from the chapter rows. The evidence says the
opposite.

## 2. The evidence

Full-content check against production, read-only:

| Story | Chapter | Full chapter length | Found in manuscript |
|---|---|---|---|
| Echoes of the Skyline | 1 | 17,851 chars | Position 24 |
| Echoes of the Skyline | 2 | 17,119 chars | Position 17,905 |
| The Gloamspire Covenant | 1 | 14,567 chars | Position 20 |
| The Gloamspire Covenant | 2 | 3,974 chars | Position 14,631 |
| Gate 1 test | 1 | 131 chars | Position 22 |

Every complete chapter string occurs inside its manuscript. The chapters are **not** missing prose
that needs appending — they are already represented in `stories.body`.

No orphaned chapter rows were found.

**And the limitation that decides the matter:** substring containment proves the chapter text is
present. It does not prove the manuscript holds nothing else. So running the migration would set
`stories.body` to a value whose only verified property is that it contains the chapters — and any
additional manuscript material would be gone with no copy. That is a one-way loss, which is why
the deployment was held.

## 3. The corrected rule

**`stories.body` is the manuscript record. `novel_chapters` rows are structured references to
parts of it.** The manuscript is never rebuilt from the chapters. Where they disagree, the
manuscript wins.

The two columns to trust for linkage: `novels.story_id` → `stories.id`, and
`novel_chapters.novel_id` → `novels.novel_id`.

## 4. What the correct repair looks like

Nothing is overwritten. The work is comparison, then a decision per story.

**4.1 Confirm containment for every chapter row**, not a sample:

```sql
select nc.chapter_id, nc.chapter_index,
       length(coalesce(nc.content,'')) as chapter_len,
       position(coalesce(nc.content,'') in coalesce(s.body,'')) as found_at
from novel_chapters nc
join novels n on n.novel_id = nc.novel_id
join stories s on s.id = n.story_id
order by n.story_id, nc.chapter_index;
```

A zero anywhere means prose that exists only in a chapter row. That would be the one case needing
an append — and it is not currently present in the data.

**4.2 Measure what the manuscript holds beyond its chapters.** This is the number the withdrawn
migration would have thrown away:

```sql
select s.id, s.title,
       length(coalesce(s.body,'')) as body_len,
       (select sum(length(coalesce(nc.content,'')))
          from novel_chapters nc join novels n on n.novel_id = nc.novel_id
         where n.story_id = s.id) as matched_chapter_len,
       length(coalesce(s.body,''))
         - (select coalesce(sum(length(coalesce(nc.content,''))), 0)
              from novel_chapters nc join novels n on n.novel_id = nc.novel_id
             where n.story_id = s.id) as unmatched_manuscript_len
from stories s
where exists (select 1 from novels n join novel_chapters nc on nc.novel_id = n.novel_id
               where n.story_id = s.id)
order by s.id;
```

`unmatched_manuscript_len` is the prose that lives in the manuscript and nowhere else. It should be
larger than zero. If it is, no reconstruction is permissible.

**4.3 Then decide, per story, and record the decision.** Two options, and the first is the safe
default: leave `stories.body` untouched and treat the chapter rows as indexes. Or, if the chapters
should carry the full text, populate the chapter rows **from** the manuscript — never the reverse.

## 5. Instead of the trigger

The withdrawn migration also installed a trigger that refreshed `stories.body` from the chapters.
That is the same fault automated: it would quietly overwrite the manuscript on the next chapter
write.

No sync trigger should be installed in that direction. If the two are to stay in step, the
reconciliation must run **from the manuscript toward the chapters**, and it must preserve
`unmatched_manuscript_len`.

## 6. Status

- The migration is **not applied**. Production is unchanged.
- No trigger installed. No database writes.
- Both bot locks remain closed.
- The historical batches marked `published` with `chapters_written = 0` remain uncorrected — a
  separate step, against database evidence.

The next action is 4.1 and 4.2, both read-only, and neither writes anything.

---

*Withdrawn on the strength of the read-only checks in the owner's report. No test was run and no
deployment was made.*
