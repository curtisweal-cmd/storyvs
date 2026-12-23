# StoryVerse — bot approval and writing grant

Final proposal, approved by the owner. Two bots, one approval section on the Account page, and a
standing grant of batches.

**Status: specification only. On a branch, not `main`, not applied.** A change to `index.html` on
`main` goes live through GitHub Pages automatically, which is why this is not there.

---

## 1. The two bots

**Bot one — the owner's.** Writes the owner's novels. Runs on the owner's account alone. Only the
owner sees its queue and approves its work. Nobody else can reach it, read it, or approve it.

**Bot two — the reader's.** Other people write alongside it and **pay by use at launch** — per use,
not a subscription, so revenue does not depend on a prediction about how much anyone will write. It
works only in the story the paying reader owns. It never touches the owner's stories, and the owner
does not approve its output — the account using it does.

**The same loop on both sides, with a different owner:** the bot writes, the batch waits, the
account reviews, the account approves, the text enters their story — and everything written is
theirs to edit afterwards in the Writing Studio, exactly as the owner edits bot writing on their own
side. The AI passes are notes on both sides, never decisions.

**Separate wallets.** The owner's spending and a reader's spending are two ledgers. A busy day for
readers cannot eat the owner's writing budget. This extends the existing rule that Library AI budget
stays separate from customer coins.

**What this requires, and is not built:** today both functions check a schedule token, not an
account. Splitting them so one answers to the owner's identity and the other to a paying user is
real work, and it is the largest item here.

## 2. The tab is called Writing Studio

One name everywhere — the tab, the page header, every spec. Not "Writing", not "writing page".

## 3. Approval lives on the Account page

A section under Settings, beside Subscription, reading **"Bot approvals"** with a count when batches
are waiting. Zero, no badge. One, "1". Three, "3". Never a dot — a dot says something happened
without saying how much.

**Only the owner's account sees it.** The row is absent from every other account's Account page, the
route renders nothing for them, and a direct URL falls through to the normal Account screen rather
than saying "not allowed" — a refusal tells an outsider the page exists.

Enforced twice: the client refuses the route, and RLS on `bot_batches` limits reads to the owner id.
A client-only check is decoration; anyone can open a console.

## 4. You pick the story at the top

**You choose the approve location here** — this section is where grants are made and where batches
are approved.

The picker works exactly as the reader's story list does — same covers, same titles, same order.
Each entry shows how many batches are waiting for it.

**And the panel fills itself in from that story.** Genre from the novel, locked for the book. Format
from the manuscript settings — serif, 18px screen, 11pt print, A5, 20mm, and the rest. The plot as
the brief: the big idea, main character, the problem, world and setting, the plot, important
characters, chapter ideas, plot points so far.

The same fields the Writing Studio writes and a reader sees. One record, so nothing is set twice. To
write a batch differently, change the story in the Writing Studio — not here.

## 5. The grant

**The next five batches, 6,000 words each.** Roughly 30,000 words. The bot writes continuously while
the count is above zero, then stops and waits for the owner to grant more. That is the whole of it:
when the count runs out, it stops.

**Stored against the bot**, decrementing as each batch completes, so it survives a restart.

**Revocable at any time** — the batch in flight finishes, then it stops. Nothing is left half-written.

**Visible** — "3 of 5 batches remaining, approx 18,000 words" — so a grant of five never means five
batches the owner never saw.

## 6. One bot picks what it writes; the owner edits everything

Within the genre and format set for the story, and on its plot, **the bot chooses what happens** —
characters, twists, locations, dialogue. That is the controlled creative freedom already agreed.

**And everything it writes is the owner's to change.** Any part it gets wrong is rewritten in the
Writing Studio the same way the owner rewrites their own words. Nothing is locked, and nothing is
off-limits after approval.

## 7. The owner is the only reviewer

**Only the owner approves.** Nothing the bot writes reaches a story until the owner approves it.

**The AI passes — plan, chapter, continuity, creative-director — are notes, not decisions.** They
give the owner scores and a list of problems so the decision is informed. They never approve
anything, and they never block anything either. The bot's own review decides only whether a batch is
worth showing the owner. The word "gate" does not apply to the AI passes; it applies only to the
owner's decision.

## 8. What each batch shows

One card per waiting batch, newest first: genre · novel title · chapter numbers · word count ·
chapter titles · whether it continues a novel or starts one · the review scores and problems ·
the cost.

**And the prose in full**, in the serif reader view. Not a summary — the owner approves the text, so
the owner reads the text.

**Three actions:** Approve, which calls `approve_story_bot_batch` and writes through the same save
path a person's save uses. Reject, which writes nothing and keeps the prose readable. Read later,
which leaves it in the queue.

## 9. It works for real

No test novel, no sandbox copy, no approved text that goes nowhere. Three protections stay, and none
is a rehearsal:

- **An existing chapter number is skipped, not replaced.** Approving cannot overwrite chapters
  already written.
- **A rejected batch keeps its text.**
- **Approving does not publish.** Publishing stays Pro-gated and owner-only. Approving puts text in
  the manuscript; it does not put it in front of readers.

## 10. What must never happen

No batch reaches a manuscript without the owner's explicit approval. No other account sees the
section, reads the queue, or approves. Bot two never reaches the owner's manuscripts.

## 11. Build order

1. **Get one batch to complete.** Apply the retry backoff and the approval gate, run one batch by
   hand with the schedule off. Nothing else here matters until a batch finishes end to end.
2. **The approval section** on the Account page. This is what makes the bots usable.
3. **The grant** — five batches, 6,000 words each.
4. **The two-bot split** — bot one private to the owner, bot two reader-facing and paid per use.

Both bot locks stay closed until step 1 completes cleanly.

---

*Approved by the owner. Nothing is applied or running. Depends on `story-bot-owner-approval.md` on
`owner-approval-gate` at `5d353086`, which is what makes a batch wait rather than self-approve.*
