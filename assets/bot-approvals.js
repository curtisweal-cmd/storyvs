/* Storyvs owner-only bot approval queue.
   Shown on the Bot Writing screen. Database RLS and the decision
   Edge Function independently enforce ownership; this UI check is not security. */
function botApprovalChapterList(batch) {
  const state = batch.working_state && typeof batch.working_state === "object" ? batch.working_state : {};
  const made = (number) => (Array.isArray(state.review_summary?.chapters) ? state.review_summary.chapters : []).find((c) => Number(c?.number) === number);
  // Newer batches list their chapters. Older ones only hold the whole story after each chapter.
  if (Array.isArray(state.chapters) && state.chapters.length) {
    return state.chapters.map((chapter) => {
      const body = String(chapter?.body || "").trim(), number = Number(chapter?.number);
      return { number, title: String(chapter?.title || ""), body, words: body ? body.split(/\s+/).length : 0, writer: made(number)?.writer, checker: made(number)?.checker };
    });
  }
  const versions = Array.isArray(state.versions) ? state.versions : [];
  let previous = String(state.expected_body || "").trim();
  return versions.map((version, index) => {
    const body = String(version?.body || "");
    const chapterBody = body.startsWith(previous) ? body.slice(previous.length).replace(/^\n\n/, "") : body;
    previous = body;
    const fullTitle = String(version?.title || "");
    const title = fullTitle.includes(" — ") ? fullTitle.split(" — ").slice(1).join(" — ") : fullTitle || ("Chapter " + (Number(batch.start_chapter || 1) + index));
    const words = chapterBody.trim() ? chapterBody.trim().split(/\s+/).length : 0;
    return { number: Number(batch.start_chapter || 1) + index, title, body: chapterBody.trim(), words };
  });
}

/* Editing opens only on finished chapters that are waiting for the owner. The server checks that again on every save. */
const botEditsOpen = new Set();
/* Words not saved yet are kept on this phone with every letter typed, so closing the app cannot lose them. */
const BOT_DRAFTS = "sv_bot_edits";
const botDrafts = () => { try { const all = JSON.parse(localStorage.getItem(BOT_DRAFTS)); return all && typeof all === "object" ? all : {}; } catch (_) { return {}; } };
function keepBotDraft(key, draft) {
  const all = botDrafts();
  if (draft) all[key] = draft; else delete all[key];
  try { localStorage.setItem(BOT_DRAFTS, JSON.stringify(all)); return true; } catch (_) { return false; }
}
const botWords = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
function botChapterEditor(batch, chapter, prose, count) {
  const box = document.createElement("div"), key = batch.batch_id + ":" + chapter.number;
  const button = (text, style, act) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn " + style; b.textContent = text; b.addEventListener("click", act);
    return b;
  };
  const closed = () => { botEditsOpen.delete(key); prose.hidden = false; box.replaceChildren(button(botDrafts()[key] ? "Carry on with your unsaved edit" : "Edit this chapter", "secondary", open)); };
  const done = () => { keepBotDraft(key, null); closed(); };
  function open() {
    botEditsOpen.add(key);
    const draft = botDrafts()[key];
    const area = document.createElement("textarea");
    area.className = "field bot-edit"; area.value = draft ? String(draft.text) : chapter.body; area.setAttribute("aria-label", "Chapter " + chapter.number);
    const note = document.createElement("p");
    note.className = "small"; note.setAttribute("role", "status");
    if (draft) note.textContent = draft.was === chapter.body ? "These are your unsaved words. Tap Save changes to keep them."
      : "These are your unsaved words. The chapter was changed after you typed them, and Save changes puts yours in its place.";
    area.addEventListener("input", () => {
      const kept = keepBotDraft(key, area.value.trim() === chapter.body ? null : { was: draft?.was ?? chapter.body, text: area.value, at: Date.now() });
      note.textContent = kept ? "" : "This phone is full, so tap Save changes before you close the app.";
    });
    const save = button("Save changes", "", async () => {
      const body = area.value.trim();
      if (body === chapter.body) return done();
      if (!body) { note.textContent = "The chapter is empty, so it was not saved."; return; }
      save.disabled = area.readOnly = true; note.textContent = "Saving…";
      let failed = "";
      try {
        const { data, error } = await sb.functions.invoke("story-bot-decision", { body: { batch_id: batch.batch_id, action: "edit", number: chapter.number, was: chapter.body, body } });
        if (error) { try { failed = (await error.context.json())?.error; } catch (_) { /* no answer */ } failed ||= "No answer from the server. Try again."; }
        else if (!data?.success) failed = data?.error || "The change was not confirmed.";
      } catch (_) { failed = "No answer from the server. Try again."; }
      save.disabled = area.readOnly = false;
      if (failed) { note.textContent = "Not saved. " + failed + " Your words are still here."; return; }
      chapter.body = prose.textContent = body; chapter.words = botWords(body);
      count.textContent = chapter.words.toLocaleString() + " words";
      done(); showToast("Chapter " + chapter.number + " saved.");
    });
    const bar = document.createElement("div");
    bar.className = "toolbar";
    bar.append(save, button("Cancel", "ghost", async () => {
      if (area.value.trim() !== chapter.body && !await askYes("Throw away your changes?", "The chapter goes back to how it was.", "Yes, throw them away", "Keep editing")) return;
      done();
    }));
    prose.hidden = true; box.replaceChildren(area, note, bar); area.focus();
  }
  closed();
  return box;
}

function renderBotApprovalCard(batch) {
  const state = batch.working_state && typeof batch.working_state === "object" ? batch.working_state : {};
  const chapters = botApprovalChapterList(batch);
  const totalWords = chapters.reduce((sum, chapter) => sum + chapter.words, 0);
  const waiting = batch.status === "reviewed" && batch.review_state === "awaiting_approval";
  const article = document.createElement("article");
  article.className = "card";
  article.style.cssText = "padding:13px;margin-top:10px";

  const top = document.createElement("div");
  top.className = "row";
  top.style.cssText = "justify-content:space-between;align-items:flex-start;gap:10px";
  const info = document.createElement("div");
  info.style.minWidth = "0";
  const title = document.createElement("b");
  title.textContent = String(state.title || "Untitled novel");
  const meta = document.createElement("div");
  meta.className = "small";
  meta.textContent = String(state.genre || "Genre not set") + " · " + (state.story_id ? "Continuation" : "New novel");
  const detail = document.createElement("div");
  detail.className = "small";
  detail.textContent = (chapters.length === 1 ? "Chapter " + chapters[0].number : "Chapters " + String(batch.start_chapter) + "–" + String(batch.end_chapter)) + " · " + totalWords.toLocaleString() + " words · " + (batch.bot_id === "contemporary_romance" ? "Romance bot" : "Dark Fantasy bot");
  info.append(title, meta, detail);
  const direction = String(state.owner_pick?.wheel?.direction || "");
  if (direction) {
    const asked = document.createElement("div");
    asked.className = "small";
    asked.textContent = "You asked for: " + direction;
    info.append(asked);
  }
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = waiting ? "Awaiting your decision" : "Rejected — text retained";
  top.append(info, badge);
  article.append(top);

  const date = document.createElement("p");
  date.className = "small";
  date.style.margin = "8px 0";
  date.textContent = "Started " + (batch.started_at || batch.scheduled_for ? new Date(batch.started_at || batch.scheduled_for).toLocaleString() : "") +
    (Number(batch.cost_cents_actual || 0) > 0 ? " · Recorded AI cost $" + (Number(batch.cost_cents_actual) / 100).toFixed(2) : "");
  article.append(date);

  const details = document.createElement("details");
  details.open = false;
  details.id = "botBatchDetails-" + batch.batch_id;
  const summary = document.createElement("summary");
  summary.textContent = waiting ? "Read and edit the chapters" : "Read the chapters";
  summary.style.cssText = "cursor:pointer;font-weight:700";
  details.append(summary);

  chapters.forEach((chapter) => {
    const section = document.createElement("section");
    section.style.cssText = "padding:12px 0;border-top:1px solid var(--line)";
    const row = document.createElement("div");
    row.className = "row";
    row.style.cssText = "justify-content:space-between;gap:8px";
    const heading = document.createElement("b");
    heading.textContent = "Chapter " + chapter.number + (chapter.title ? " — " + chapter.title : "");
    const count = document.createElement("span");
    count.className = "small";
    count.textContent = chapter.words.toLocaleString() + " words";
    row.append(heading, count);
    const prose = document.createElement("div");
    prose.textContent = chapter.body;
    prose.className = "bot-prose";
    section.append(row);
    if (chapter.writer) {
      const by = document.createElement("div");
      by.className = "small";
      by.textContent = "Written by " + chapter.writer + (chapter.checker ? ", checked by " + chapter.checker : "");
      section.append(by);
    }
    section.append(prose);
    if (waiting && Array.isArray(state.chapters)) section.append(botChapterEditor(batch, chapter, prose, count));
    details.append(section);
  });
  if (!chapters.length) {
    const missing = document.createElement("p");
    missing.className = "small";
    missing.textContent = "No chapter text was found in this batch record. Do not approve it.";
    details.append(missing);
  }
  article.append(details);

  const reviewSummary = state.review_summary && typeof state.review_summary === "object" ? state.review_summary : null;
  const attention = Array.isArray(reviewSummary?.needs_attention) ? reviewSummary.needs_attention : [];
  if (attention.length) {
    const warn = document.createElement("div");
    warn.setAttribute("role", "note");
    warn.style.cssText = "margin:10px 0;padding:11px 12px;border:1px solid #c9973a;border-radius:12px;background:#2a2111;color:#ffe2a0";
    const head = document.createElement("b");
    head.textContent = "Read closely before you approve";
    warn.append(head);
    attention.forEach((text) => {
      const line = document.createElement("p");
      line.style.margin = "6px 0 0";
      line.textContent = String(text);
      warn.append(line);
    });
    details.before(warn);
  }
  if (reviewSummary) {
    const reviewDetails = document.createElement("details");
    reviewDetails.style.marginTop = "10px";
    const reviewHeading = document.createElement("summary");
    reviewHeading.textContent = "AI review scores and findings · advisory only";
    reviewHeading.style.cssText = "cursor:pointer;font-weight:700";
    const reviewText = document.createElement("pre");
    reviewText.textContent = JSON.stringify(reviewSummary, null, 2);
    reviewText.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 monospace;margin-top:8px";
    reviewDetails.append(reviewHeading, reviewText);
    article.append(reviewDetails);
  } else {
    const review = document.createElement("p");
    review.className = "small";
    review.style.cssText = "margin-top:10px;white-space:pre-wrap";
    review.textContent = "There are no saved check details for this batch. The decision is yours.";
    article.append(review);
  }
  const notes = String(batch.gemini_notes || batch.final_verdict || "");
  if (notes) {
    const note = document.createElement("p");
    note.className = "small";
    note.style.cssText = "margin-top:8px;white-space:pre-wrap";
    note.textContent = "Additional review notes: " + notes;
    article.append(note);
  }

  if (waiting) {
    const meaning = document.createElement("p");
    meaning.className = "small";
    meaning.style.marginTop = "12px";
    meaning.textContent = "Edit anything you like first. Approve adds these chapters to the story in your Library and does not publish it. Reject keeps them out. Neither one lets the bots write by themselves.";
    article.append(meaning);
    const actions = document.createElement("div");
    actions.className = "toolbar";
    actions.style.cssText = "margin-top:12px;flex-wrap:wrap";
    const approve = document.createElement("button");
    approve.className = "btn";
    approve.type = "button";
    approve.textContent = "Approve";
    approve.addEventListener("click", () => decideBotBatch(batch.batch_id, "approve"));
    const reject = document.createElement("button");
    reject.className = "btn secondary";
    reject.type = "button";
    reject.textContent = "Reject";
    reject.addEventListener("click", () => decideBotBatch(batch.batch_id, "reject"));
    const later = document.createElement("button");
    later.className = "btn ghost";
    later.type = "button";
    later.textContent = "Read later";
    later.addEventListener("click", () => {
      details.open = false;
      showToast("Left in your approval queue.");
    });
    actions.append(approve, reject, later);
    article.append(actions);
  } else {
    const rejected = document.createElement("p");
    rejected.className = "small";
    rejected.style.marginTop = "10px";
    rejected.textContent = "This batch was rejected. Its prose remains available here; no manuscript was changed.";
    article.append(rejected);
  }
  return article;
}

/* Reading only: every chapter the bots have written, finished batch or not. Nothing here can approve, change or publish. */
const BOT_READ_HINT = "Tap a book, then tap a chapter to read it. Reading changes nothing: it does not approve or publish anything.";
let botReadShown = "";
/** A repair can leave one of its own marker lines behind. They are not part of the story. */
const withoutMarks = (text) => String(text || "").split("\n").filter((line) => !/^\s*(?:={3,}|<<<\s*OLD|<<<|>>>)\s*$/.test(line)).join("\n").replace(/\n{4,}/g, "\n\n").trim();
/** The chapter's own heading line is left out, because the row above the text already says it. */
function botReadable(chapter) {
  const lines = withoutMarks(chapter.body).split("\n"), bare = (line) => String(line || "").replace(/[*#]/g, "").trim();
  let title = String(chapter.title || "");
  const heading = bare(lines[0]).match(/^chapter\s+\d+\s*(?:[:.–—-]\s*(.*))?$/i);
  if (heading && bare(lines[0]).length < 120) {
    lines.shift();
    if (heading[1]) title ||= heading[1];
    else if (lines[0]?.trim() && bare(lines[0]).length < 80 && !lines[1]?.trim()) title = bare(lines.shift()) || title;
  }
  return { title, body: lines.join("\n").trim() };
}
function botReadProse(text) {
  const prose = document.createElement("div");
  prose.className = "bot-prose";
  // *Words* and **words** are shown slanted and bold. Text always goes in as text, never as markup.
  text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/).forEach((part, i) => {
    if (i % 2 === 0) { prose.append(part); return; }
    const strong = part.startsWith("**"), mark = document.createElement(strong ? "b" : "em");
    mark.textContent = part.slice(strong ? 2 : 1, strong ? -2 : -1);
    prose.append(mark);
  });
  return prose;
}
function botReadBooks(held, reading) {
  const waiting = (held || []).map((batch) => ({
    id: batch.batch_id, bot: batch.bot_id, at: batch.started_at, title: batch.working_state?.title, chapters: botApprovalChapterList(batch), draft: null,
    state: batch.status === "reviewed" ? "Waiting for your decision. Edit or approve it below, under Approve and edit." : "You rejected this one. It is not in your story.",
  }));
  const rest = (reading || []).map((batch) => ({
    id: batch.batch_id, bot: batch.bot_id, at: batch.started_at, title: batch.title, chapters: batch.chapters, draft: batch.draft,
    state: batch.status === "running" ? "The bot is still working on this, so the words may change."
      : batch.status === "skipped" ? "Set aside. It is not in your story." : "Paused before it was finished, so the words may change.",
  }));
  return [...waiting, ...rest].filter((book) => book.chapters.length || book.draft).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}
function renderBotReading(held, reading) {
  const box = $("botReadBox"), list = $("botReadList"), status = $("botReadStatus");
  if (!box) return;
  const books = botReadBooks(held, reading);
  box.hidden = false;
  status.textContent = !Array.isArray(reading) ? "Unfinished chapters could not load. They are safe. Tap Refresh under Approve and edit to try again."
    : books.length ? BOT_READ_HINT : "The bots have not written anything to read yet.";
  // Coming back to the app loads this again. An unchanged list is left alone, so the page does not jump while you read.
  const now = JSON.stringify(books);
  if (now === botReadShown) return;
  const open = new Set([...list.querySelectorAll("details[open]")].map((d) => d.dataset.key));
  botReadShown = now;
  const fold = (key, className, label, small) => {
    const d = document.createElement("details"), s = document.createElement("summary"), b = document.createElement("b"), note = document.createElement("span");
    d.className = className; d.dataset.key = key; d.open = open.has(key);
    b.textContent = label; note.className = "small"; note.textContent = small;
    const sign = document.createElement("span");
    const say = () => { sign.textContent = d.open ? "Tap to close ▲" : "Tap to open ▼"; };
    sign.className = "bot-open-sign"; say(); d.addEventListener("toggle", say);
    s.append(b, note, sign); d.append(s);
    return d;
  };
  list.replaceChildren(...books.map((book) => {
    const chapters = [...book.chapters, ...(book.draft ? [{ ...book.draft, draft: true }] : [])];
    const d = fold(book.id, "bot-book", String(book.title || "Untitled novel"),
      (book.bot === "contemporary_romance" ? "Romance bot" : "Dark Fantasy bot") + " · " + chapters.length + (chapters.length === 1 ? " chapter" : " chapters") + " to read");
    const state = document.createElement("p");
    state.className = "small"; state.textContent = book.state;
    d.append(state, ...chapters.map((chapter) => {
      const { title, body } = botReadable(chapter);
      const c = fold(book.id + ":" + chapter.number, "bot-chapter", "Chapter " + chapter.number + (title ? ": " + title : ""),
        botWords(body).toLocaleString() + " words" + (chapter.draft ? " · Draft, not finished" : ""));
      const close = document.createElement("button");
      close.type = "button"; close.className = "btn secondary"; close.textContent = "Close this chapter";
      close.addEventListener("click", () => { c.open = false; c.scrollIntoView({ block: "center" }); });
      c.append(botReadProse(body), close);
      return c;
    }));
    return d;
  }));
}

/* Opening the page asks for this list from several places at once. They share one load, so the list is not rebuilt under a finger. */
let botLoading = null;
function loadBotApprovals() {
  botLoading ||= loadBotLists().finally(() => { botLoading = null; });
  return botLoading;
}
const askBotList = () => sb.functions.invoke("story-bot", { body: { action: "list" } });
async function loadBotLists() {
  const box = $("botApprovalsBox");
  const status = $("botApprovalStatus");
  const list = $("botApprovalList");
  const count = $("botApprovalCount");
  if (!box || !status || !list || !count) return;
  if (!sb || !me || !isAdmin) {
    clearBotApprovals();
    return;
  }
  box.style.display = "block";
  if (botEditsOpen.size) return; // Never reload over a chapter that is being edited.
  status.textContent = "Loading your approval queue…";
  // The bot's own function checks this is the owner and returns their held batches.
  let { data: held, error: heldError } = await askBotList();
  // A phone that was asleep often loses its first request.
  if (heldError) { await new Promise((done) => setTimeout(done, 1500)); ({ data: held, error: heldError } = await askBotList()); }
  const { data, error } = !heldError && Array.isArray(held?.batches) ? { data: held.batches, error: null } : await sb.from("bot_batches")
    // Everything, so one column missing from the database cannot empty the whole queue.
    .select("*")
    .in("status", ["reviewed", "blocked"])
    .in("review_state", ["awaiting_approval", "owner_rejected"])
    .limit(100);
  if (!me || !isAdmin) { clearBotApprovals(); return; } // Logged out while it loaded.
  if (!error) renderBotReading(data, heldError ? null : held?.reading);
  else if ($("botReadBox")) { $("botReadBox").hidden = false; $("botReadStatus").textContent = "The chapters could not load. They are safe. Tap Refresh under Approve and edit to try again."; }
  if (error) {
    status.textContent = error.code === "42501"
      ? "Your account does not have permission to read the bot batches yet. Finished chapters are safe and will show here once it does."
      : "Your approval queue could not load. Finished chapters are safe. Tap Refresh to try again. (" + (error.message || "no details") + ")";
    console.warn("Bot approval queue:", error.message);
    return;
  }
  const when = (row) => Date.parse(row.started_at || row.scheduled_for || row.created_at || "") || 0;
  const rows = (data || []).sort((a, b) => when(b) - when(a)).slice(0, 30);
  const waiting = rows.filter((row) => row.status === "reviewed" && row.review_state === "awaiting_approval").length;
  count.textContent = waiting ? "(" + waiting + ")" : "";
  status.textContent = waiting ? waiting + " batch" + (waiting === 1 ? "" : "es") + " waiting for your decision." : "Nothing to approve yet. The Approve and Reject buttons show up here when a bot has finished all its chapters. To read what is written so far, look under Read what the bots wrote.";
  list.replaceChildren(...rows.map(renderBotApprovalCard));
}

function clearBotApprovals() {
  const box = $("botApprovalsBox");
  if (box) box.style.display = "none";
  if ($("botApprovalList")) $("botApprovalList").replaceChildren();
  if ($("botApprovalCount")) $("botApprovalCount").textContent = "";
  if ($("botReadBox")) { $("botReadBox").hidden = true; $("botReadList").replaceChildren(); botReadShown = ""; }
}

const botDecisionBusy = new Set();
async function decideBotBatch(batchId, action) {
  if (!me || !isAdmin || !sb) {
    showToast("Only the story owner can decide these batches.");
    return;
  }
  if (!["approve", "reject"].includes(action) || botDecisionBusy.has(batchId)) return;
  if ([...botEditsOpen].some((key) => key.startsWith(batchId))) { showToast("Save or cancel your edit first."); return; }
  if (Object.keys(botDrafts()).some((key) => key.startsWith(batchId + ":"))) { showToast("You have an unsaved edit in this batch. Open it, then save or cancel it first."); return; }
  if (action === "reject" && !await askYes("Reject this batch?", "Its chapters stay here to read, and nothing is added to your story.", "Yes, reject it", "Not now")) return;
  botDecisionBusy.add(batchId);
  try {
    const { data, error } = await sb.functions.invoke("story-bot-decision", { body: { batch_id: batchId, action } });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "The decision was not confirmed.");
    showToast(action === "approve" ? "Batch approved and saved to your manuscript." : "Batch rejected. Its text remains in your queue.");
    await botLoading;
    await loadBotApprovals();
    window.loadBotBooks?.();
    if (action === "approve") await refreshLibrary();
  } catch (error) {
    console.error("Bot batch decision:", error);
    showToast("Could not " + action + " this batch: " + (error?.message || "Please refresh and try again."));
  } finally {
    botDecisionBusy.delete(batchId);
  }
}

window.loadBotApprovals = loadBotApprovals;
window.clearBotApprovals = clearBotApprovals;
const botApprovalRefresh = $("botApprovalRefresh");
if (botApprovalRefresh) botApprovalRefresh.addEventListener("click", () => { window.loadBotApprovals(); window.loadBotBooks?.(); });
if (typeof isAdmin !== "undefined" && isAdmin) loadBotApprovals();
else clearBotApprovals();
