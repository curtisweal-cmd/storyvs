/* The Bot Writing page: a whole book on the framed page, every chapter under its own bold line that opens and closes, and one chapter edited at a time.
   Only the owner sees it. Books come from the Library (action "book") and from batches still being written (botReadBooks()). What the buttons do is in bot-actions.js. */
window.botPage = (() => {
  const KEEP = "sv_bot_page", { can: allowed, play, approve, approveAll, allOf, turnDown, assistant, save, mark: markOf } = window.botPageActions;
  const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
  // batches: what the bots are writing or stopped with. shelf: the bots' books in the Library. books: both together, one entry for each book.
  let batches = [], shelf = [], books = [], loaded = false, failed = false, editing = null, shown = "";
  // Which book was open is remembered. The chapter is not: a book opens on the first chapter that waits for a yes.
  let at = { book: load(KEEP, null)?.book }, landing = null, opened = new Set();

  const own = (book) => [...book.chapters, ...(book.draft ? [{ ...book.draft, draft: true }] : [])];
  const chaptersOf = (book) => book.view || own(book);
  /** One list: each book in the Library with whatever is still being written for it, then the books that are not in the Library yet. */
  function gather() {
    const near = (b) => shelf.find((s) => s.story_id === b.story_id);
    for (const book of shelf) {
      const last = Math.max(0, ...book.chapters.map((c) => c.number)), more = new Map();
      for (const batch of batches.filter((b) => near(b) === book)) for (const c of own(batch)) if (c.number > last && !more.has(c.number)) more.set(c.number, { ...c, from: batch, real: c });
      book.running = batches.some((b) => near(b) === book && b.running);
      book.view = [...book.chapters, ...[...more.values()].sort((a, b) => a.number - b.number)];
    }
    // A batch whose chapters are all in its book by now has nothing more to show.
    books = [...shelf, ...batches.filter((b) => !near(b) || own(b).some((c) => c.turned_down))].filter((b) => b.saved || chaptersOf(b).length)
      .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  }
  const viewOf = (id) => books.find((b) => b.id === id) || shelf.find((s) => batches.some((b) => b.id === id && b.story_id === s.story_id));
  const nameOf = (chapter) => { const { title } = botReadable(chapter); return title || "Chapter " + chapter.number; };

  // A batch that was set aside waits for nobody.
  const undecided = (batch) => batch.unfinished !== false && allOf(batch).length > 0;
  const ready = (book) => (book.saved ? batches.some((b) => b.story_id === book.story_id && undecided(b)) : undecided(book));
  const gone = (book) => !book.saved && !!window.botStoryGone?.(book.story_id);
  /** The first chapter of a book that waits for a yes or no. */
  const waiting = (list, view) => list.find((c) => (c.from || !view.saved) && !c.draft && !c.turned_down && undecided(c.from || view));

  /** The book on the page and the chapter the buttons work on: the one opened last, or the first. */
  function now() {
    const view = viewOf(at.book) || books.find(ready) || books[0];
    if (!view) return null;
    const list = chaptersOf(view), row = list.find((c) => Number(c.number) === Number(at.number)) || waiting(list, view) || list[0];
    if (!row) return { view, book: view, chapter: null, list, index: 0, title: "", body: "", el: $("bpBody") };
    const book = row.from || view, chapter = row.real || row, { title, body } = botReadable(chapter);
    return { view, book, chapter, list, index: list.indexOf(row), title, body, el: $("bpBody") };
  }
  const can = (name, n) => n?.chapter ? allowed(name, n) : loaded ? n ? "This book is still loading." : "The bots have not written anything yet. Tap Write to start one." : "The chapters are still loading.";
  const BOT = { contemporary_romance: "Writing Bot 2", romance: "Writing Bot 2", free_team: "Free bots", "free-team": "Free bots" };
  const botOf = (book) => BOT[book.bot] || "Writing Bot 1";

  function status(n) {
    if (editing) return editing.note || "You are editing this chapter.";
    if (!n?.chapter) return "";
    if (gone(n.book)) return can("approve", n);
    if (window.botOwl && !n.book.saved && !n.chapter.draft && !n.book.running && n.book.unfinished === undefined) return n.book.owl ? "The Owl says: " + n.book.owl : "The Owl is checking this chapter.";
    if (n.chapter.draft) return n.book.running ? "The bot is writing this chapter now." : "Draft. The bot has not finished this chapter.";
    if (n.chapter.turned_down) return n.chapter.owl_said || "You turned this chapter down. Its words are kept.";
    if (n.book.saved) return n.view.running ? "The bots are writing the next chapters." : n.view.ended ? "The bots finished this book. It is your turn." : (window.botOwl ? "This one is in your book." : "You approved this one.") + " The bots write the next chapters at their next turn.";
    return can("approve", n) === true ? "Finished. Waiting for your yes or no." : n.book.state;
  }
  function render() {
    const n = now(), view = n?.view;
    $("bpTitle").value = view ? String(view.title || "Untitled novel") : "Bot stories";
    $("bpAbout").textContent = view ? botOf(view) : "Only you can see this page";
    const art = coverArt(view && botOf(view) === "Writing Bot 2" ? "Romance" : "Fantasy", view?.story_id ?? view?.id ?? "bots");
    if ($("bpArt").getAttribute("src") !== art) $("bpArt").src = art;
    const many = view ? view.view || !view.saved ? n.list.length : view.total : 0;
    $("bpNumber").textContent = many; $("bpNumberWord").textContent = many === 1 ? "chapter" : "chapters";
    if (!editing) { draw(n); $("bpWords").textContent = (n ? n.list.reduce((sum, c) => sum + wordCount(botReadable(c).body), 0) || view.words || 0 : 0).toLocaleString(); }
    $("bpStatus").textContent = status(n);
    const pill = $("hdBot"), yes = n?.chapter && !n.chapter.turned_down && can("approve", n) === true, turn = yes || !!(n?.book.saved && view.ended && !view.running); pill.hidden = !n;
    const draft = n?.chapter?.draft || view?.running;
    pill.dataset.state = editing ? "busy" : turn ? "warn" : draft ? "busy" : "ok";
    pill.querySelector("span").textContent = editing ? "Editing" : turn ? "Your turn" : n?.chapter?.draft ? "Draft" : n?.chapter?.turned_down ? "Turned down" : draft ? "Writing" : "Written";
    showSaved(editing);
    pill.setAttribute("aria-label", "Choose a book");
    // While you edit, the thin row holds only the two ways out of it.
    $("bpPrev").hidden = $("bpNext").hidden = !!editing; $("bpBooks").hidden = !!editing;
    $("bpEdit").textContent = editing ? "Done" : "Edit"; $("bpTurnDown").textContent = editing ? "Undo changes" : "Turn down";
    $("bpPrev").classList.toggle("off", !n || n.index === 0); $("bpNext").classList.toggle("off", !n || n.index >= n.list.length - 1);
    for (const [id, name] of [["bpEdit", "edit"], ["bpTurnDown", "turnDown"], ["bpApprove", "approve"], ["bpPlay", "play"], ["bpAssistant", "assistant"]])
      $(id).classList.toggle("off", editing ? id === "bpApprove" || id === "bpAssistant" : can(name, n) !== true);
  }

  /* ---- The book itself ---- */
  const make = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };
  const press = (text, act, className) => { const b = make("button", className, text); b.type = "button"; b.addEventListener("click", act); return b; };
  const book = make("div", "bk"); $("bpPage").prepend(book);
  const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"];
  const keyOf = (n, c) => (c.from || n.view).id + ":" + c.number;

  /** The words of one chapter, set like a printed book. Text always goes in as text, never as markup. */
  function pages(c) {
    const { title, body } = botReadable(c), box = make("div", "bk-t"), top = make("div", "hh");
    top.append(make("b", "", c.number ? "Chapter " + (COUNT[c.number] || c.number) : "Opening"), ...(title && c.number ? [make("strong", "", title)] : []), make("span", "", "❦")); box.append(top);
    let first = true, drop = true;
    for (const text of body.split(/\n\s*\n|\n/)) {
      const line = text.trim(); if (!line) continue;
      if (/^(?:[*•#~_–—-]\s*){1,7}$/.test(line)) { box.append(make("div", "s", "***")); first = true; continue; }
      const p = make("p", (first ? "f" : "") + (drop && /^[A-Za-z]/.test(line) ? " d" : "")); p.append(...botReadProse(line).childNodes); box.append(p); first = drop = false;
    }
    if (c.draft) box.append(make("p", "bk-more", "The bot has not finished this chapter."));
    return box;
  }
  function section(n, c) {
    const key = keyOf(n, c), mine = editing?.key === key, on = mine || opened.has(c.number), { title, body } = botReadable(c);
    const box = make("section", "bk-ch" + (on ? " on" : "")), head = press("", () => toggle(c.number), "bk-h"), name = make("span");
    box.dataset.number = c.number; head.setAttribute("aria-expanded", on);
    name.append(make("small", "", c.number ? "Chapter " + c.number : "Opening"), make("b", "", title && c.number ? title : c.number ? "" : "Before chapter 1"));
    const state = c.draft ? (c.from?.running || n.view.running ? "Being written" : "Draft") : c.turned_down ? "Turned down" : c.from || !n.view.saved ? "New" : "";
    head.append(name, make("em", "", (state ? state + " · " : "") + wordCount(body).toLocaleString() + " words"), make("i", "", on ? "−" : "+")); box.append(head);
    if (!on) return box;
    if (mine) {
      const row = make("div", "bk-a"); row.append(press("Done", saveEdit), press("Undo changes", cancelEdit));
      box.append($("bpBody"), make("p", "bk-n"), row); return box;
    }
    const row = make("div", "bk-a"), act = (name) => () => { at = { book: n.view.id, number: c.number }; store(KEEP, at); run(name); };
    if (!c.draft) row.append(press("Edit this chapter", act("edit")));
    row.append(press("Read aloud", act("play")), press("Close " + (c.number ? "chapter " + c.number : "this part"), () => { toggle(c.number); show(c.number); }, "w"));
    box.append(pages(c), row); return box;
  }
  /** The page is built again only when something on it changed, so it does not jump while you read. */
  function draw(n) {
    const view = n?.view, list = n?.list || [];
    const key = !n ? "none" + loaded + failed : JSON.stringify([view.id, view.title, view.ended, view.running, !!view.view, editing?.key, [...opened], list.map((c) => [c.number, c.title, !!c.draft, !!c.turned_down, !!c.from, markOf(c.body)])]);
    if (key === shown) return;
    shown = key; const place = page.scrollTop;
    $("bpPage").append($("bpBody")); // Never thrown away with the old page.
    if (!n || !list.length) {
      const wait = n ? n.view.failed ? "This book could not load. It is safe. Tap Books to try again." : "Opening the book…" : failed ? "The chapters could not load. They are safe. Tap Books to try again." : loaded ? "The bots have not written anything to read yet. Tap Write to have a bot write a chapter." : "Loading what the bots wrote…";
      book.replaceChildren(make("p", "bk-wait", wait)); return;
    }
    const top = make("div", "bk-top"), words = list.reduce((sum, c) => sum + wordCount(botReadable(c).body), 0), size = list.filter((c) => !c.draft).length;
    top.append(make("h2", "", String(view.title || "Untitled novel")),
      make("p", "", (view.ended ? "The bots finished this book · " : "") + size + (size === 1 ? " chapter · " : " chapters · ") + words.toLocaleString() + " words" + (view.running ? " · being written now" : "")),
      press("Open all", () => { opened = new Set(list.map((c) => c.number)); render(); }), press("Close all", () => { opened.clear(); render(); }));
    book.replaceChildren(top, ...list.map((c) => section(n, c)));
    page.scrollTop = place;
  }
  function toggle(number) {
    if (editing) { showToast("Tap Done first, then try again."); return; }
    if (opened.has(number)) opened.delete(number);
    else { opened.add(number); at = { book: now().view.id, number }; store(KEEP, at); }
    render();
  }
  const rowOf = (number) => book.querySelector('.bk-ch[data-number="' + Number(number) + '"]');
  /** Brings a chapter's line to the top of the page. */
  function show(number) {
    const row = rowOf(number); if (!row) return;
    const e = page.getBoundingClientRect().height / (page.offsetHeight || 1) || 1;
    if (page.scrollHeight > page.clientHeight + 4 && getComputedStyle(page).overflowY !== "visible") page.scrollTop += (row.getBoundingClientRect().top - page.getBoundingClientRect().top) / e;
    else row.scrollIntoView({ block: "start" });
  }

  function open(id, number) {
    if (editing) { showToast("Tap Done first, then try again."); return false; }
    const view = viewOf(id); if (view && view !== now()?.view) opened.clear();
    at = { book: view?.id ?? id, number }; store(KEEP, at);
    if (number !== undefined) opened.add(Number(number));
    if (view?.saved) window.wheelFollows?.(view.story_id);
    render(); fetchBook(); if (number !== undefined) show(number); return true;
  }
  /** Opens a book at the first chapter that waits, unfolded and at the top. Its words may still be on their way, so render() finishes this. */
  function openWaiting(id) { const view = viewOf(id); if (!view || !open(id)) return; landing = view.id; land(); }
  function land() {
    const n = now(); if (!landing || n?.view.id !== landing || !n.list.length || (n.view.saved && !n.view.loaded)) return;
    landing = null; const c = waiting(n.list, n.view); if (!c) return;
    at = { book: n.view.id, number: c.number }; store(KEEP, at); opened.add(c.number); render(); show(c.number);
  }
  function step(by) {
    const n = now(), next = n?.list[n.index + by];
    if (next) { stopReading(); opened.delete(n.list[n.index].number); open(n.view.id, next.number); }
    else if (n) showToast(by < 0 ? "This is the first chapter." : "This is the last chapter so far.");
  }

  function run(name) {
    const n = now(), ok = editing ? "Tap Done first, then try again." : can(name, n);
    if (ok !== true) { showToast(ok); return; }
    if (["play", "assistant", "edit"].includes(name) && !opened.has(n.chapter.number)) { opened.add(n.chapter.number); render(); show(n.chapter.number); }
    if (name === "edit") return edit(n);
    if (name === "play") { play(n); return hearAbove(); }
    if (name === "assistant") return assistant(n);
    if (name === "turnDown") return turnDown(n);
    const all = allOf(n.book);
    if (all.length < 2 || n.chapter.turned_down) return approve(n);
    sheet("Approve", "Approved chapters go into your story. Nothing is published.", [
      ["Approve all " + all.length + " chapters", "", () => approveAll(n.book)], ["Approve chapter " + n.chapter.number, "Only this one", () => approve(n)],
    ]);
  }

  /** The same unsaved-words store as the old approval list, so nothing typed is lost when the app closes. */
  function edit(n) {
    const key = n.book.id + ":" + n.chapter.number, draft = botDrafts()[key], el = n.el, was = n.chapter.body;
    if (Array.isArray(draft?.tried)) n.chapter.tried = draft.tried;
    editing = { key, n, was, start: was }; botEditsOpen.add(key); stopReading();
    el.readOnly = false; el.value = draft ? String(draft.text) : was; el.scrollTop = 0;
    if (draft) { editing.note = "These are your words from last time. Saving them now…"; saveSoon(300); } else editing.note = "Your changes save by themselves.";
    shown = ""; draw(n); render(); show(n.chapter.number); el.focus({ preventScroll: true });
  }
  function endEdit() {
    const { n } = editing;
    clearTimeout(saveTimer); botEditsOpen.delete(editing.key); editing = null; shown = ""; $("bpBody").readOnly = true; gather(); render(); show(n.chapter.number);
    // The Library keeps its own copy of the story, so it hears about the new words too.
    if (n.book.saved && typeof refreshLibrary === "function") refreshLibrary().catch(() => {});
  }

  /* Every change saves by itself a moment after you stop typing. The phone keeps a copy from the first letter until the server has it. */
  let saveTimer = null, waits = 0;
  const saveSoon = (ms) => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, ms); };
  const say = (e, note, state = "warn") => {
    e.note = note; e.state = state;
    if (editing === e) { $("bpStatus").textContent = status(); showSaved(e); const n = book.querySelector(".bk-n"); if (n) { n.textContent = note; n.dataset.state = state; } }
  };
  /** The green tick is only for words the server has. */
  function showSaved(e) {
    const state = e?.state || "ok", pill = $("hdBot");
    $("bpStatus").dataset.state = state; if (!e) return;
    pill.dataset.state = state; pill.querySelector("span").textContent = state === "ok" ? "Editing" : state === "busy" ? "Saving" : "Not saved";
  }
  /** Sends the words on the page. True when the server has every one of them. One send at a time. */
  function saveNow() {
    const e = editing; clearTimeout(saveTimer);
    if (!e) return Promise.resolve(true);
    return e.sending ||= send(e).finally(() => { e.sending = null; });
  }
  async function send(e) {
    const el = $("bpBody"), text = el.value.trim(), chapter = e.n.chapter;
    e.stuck = !text;
    if (!text) { say(e, "The page is empty, so nothing was saved. Your chapter is still as it was."); return false; }
    if (text === chapter.body.trim() && chapter.tried === undefined) { keepBotDraft(e.key, null); say(e, "All changes saved.", "ok"); return true; }
    say(e, "Saving…", "busy"); keepBotDraft(e.key, { was: chapter.body, text: el.value, tried: [...(chapter.tried || []), markOf(text)], at: Date.now() });
    const r = await save(e.n.book, chapter, text), still = editing === e ? el.value : text;
    e.stuck = !!r.error;
    if (r.error) {
      keepBotDraft(e.key, { was: chapter.body, text: still, tried: chapter.tried, at: Date.now() });
      if (!r.again) { say(e, "Not saved. " + r.error + " Your words are kept on this phone."); return false; }
      say(e, "Not saved yet. Your words are kept on this phone, and it keeps trying.");
      if (editing === e) saveSoon(Math.min(60000, 3000 * 2 ** waits++));
      return false;
    }
    waits = 0;
    if (still.trim() !== text) { keepBotDraft(e.key, { was: chapter.body, text: still, at: Date.now() }); if (editing === e) saveSoon(1200); return false; }
    keepBotDraft(e.key, null); say(e, "All changes saved.", "ok");
    return true;
  }
  async function saveEdit() {
    const e = editing; if (e.closing) return; e.closing = true;
    // Words typed while a save is on its way need one more.
    let done = false; for (let n = 0; n < 3 && !done && editing === e; n++) { done = await saveNow(); if (e.stuck) break; }
    e.closing = false; if (editing !== e) return;
    if (!done) { showToast(e.note); return; }
    showToast("Chapter " + e.n.chapter.number + " saved."); endEdit(); if (!e.n.book.saved) window.loadBotApprovals(true);
  }
  async function cancelEdit() {
    const e = editing, el = $("bpBody"); if (e.closing) return;
    if (el.value.trim() !== e.start.trim() || e.n.chapter.body !== e.start) {
      if (!await askYes("Undo all your changes?", "The chapter goes back to how it was when you tapped Edit.", "Yes, undo them", "Keep editing") || editing !== e) return;
      el.value = e.start; await e.sending; await saveEdit(); return;
    }
    keepBotDraft(e.key, null); endEdit();
  }
  /** Words that never reached the server last time are sent as soon as their chapter is here again. */
  let catching = false;
  async function sendKept() {
    if (catching || !window.botDecideReady) return; catching = true;
    try {
      for (const [key, draft] of Object.entries(botDrafts())) {
        const cut = key.lastIndexOf(":"), id = key.slice(0, cut), book = batches.find((b) => b.id === id) || shelf.find((b) => b.id === id);
        if (book?.saved && !book.view && !await fetchBook(book)) continue;
        const chapter = book?.chapters.find((c) => c.number === Number(key.slice(cut + 1)));
        if (!chapter || editing || allowed("edit", { book, chapter }) !== true) continue;
        const text = String(draft?.text || "").trim(), there = chapter.body.trim();
        if (!text || text === there) { if (text) keepBotDraft(key, null); continue; }
        // The chapter was changed somewhere else since. Nothing is written over it: Edit shows the kept words.
        if (there !== String(draft.was || "").trim() && !(Array.isArray(draft.tried) && draft.tried.includes(markOf(there)))) continue;
        if (Array.isArray(draft.tried)) chapter.tried = draft.tried;
        const r = await save(book, chapter, text);
        if (r.error) { if (r.again) setTimeout(sendKept, 30000); continue; }
        if (String(botDrafts()[key]?.text || "").trim() === text) keepBotDraft(key, null);
        showToast("Your unsaved words in chapter " + chapter.number + " are saved now."); render();
      }
    } finally { catching = false; }
  }
  addEventListener("online", () => { waits = 0; if (editing) saveNow(); else sendKept(); });
  document.addEventListener("visibilitychange", () => { if (editing) saveNow(); });
  addEventListener("pagehide", () => { if (editing) saveNow(); });

  /** The whole page moves as one: the Bot Wheel at the top, then the book. */
  const page = $("bots");

  /** The box that shows the words while they are read sits on top of the bar, so Play and Approve stay in reach. */
  function hearAbove() {
    const box = $("botHear"); if (!box || !$("bots").classList.contains("active")) return;
    box.style.bottom = (innerHeight - $("bpDock").getBoundingClientRect().top + 6) / (Number(getComputedStyle(box).zoom) || 1) + "px";
  }

  /** A pop-up menu in the app's own style. Each row is [label, small text, what it does]. */
  function sheet(title, text, rows) {
    const back = document.createElement("div"), box = document.createElement("div"), h = document.createElement("h3"), p = document.createElement("p"), ol = document.createElement("ol"), grid = document.createElement("div");
    back.className = "story-menu-backdrop"; box.className = "story-menu auto-ch"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
    h.textContent = title; p.textContent = text; ol.className = "auto-list ch-list"; grid.className = "story-menu-grid";
    for (const [label, small, act] of rows) {
      const li = document.createElement("li");
      if (act) {
        const b = document.createElement("button"), name = document.createElement("b"), note = document.createElement("span");
        b.type = "button"; name.textContent = label; note.textContent = small; b.append(name, note); b.addEventListener("click", () => { back.remove(); act(); }); li.append(b);
      } else { const name = document.createElement("b"); li.className = "bp-book"; name.textContent = label; const note = document.createElement("span"); note.textContent = small; li.append(name, note); }
      ol.append(li);
    }
    const close = document.createElement("button"); close.type = "button"; close.className = "wide"; close.textContent = "Close"; close.addEventListener("click", () => back.remove()); grid.append(close);
    box.append(h, p); if (rows.length) box.append(ol); box.append(grid); back.append(box);
    back.addEventListener("click", (e) => { if (e.target === back) back.remove(); }); back.addEventListener("keydown", (e) => { if (e.key === "Escape") back.remove(); });
    document.body.append(back); (ol.querySelector("button") || close).focus({ preventScroll: true });
  }
  function list() {
    if (editing) { showToast("Tap Done first, then try again."); return; }
    const n = now(); if (n?.view.failed) fetchBook();
    if (!books.length && !finish().length) { if (failed || loaded) { showToast("Looking for chapters…"); refresh(); } return; }
    sheet("Your bot books", "Tap one to open it.", [...books.map((b) => {
      const size = b.saved && !b.view ? b.total : chaptersOf(b).length;
      return [String(b.title || "Untitled novel"), botOf(b) + " · " + size + (size === 1 ? " chapter" : " chapters") + " · " + (gone(b) ? "deleted story, only to read" : b.running ? "being written" : ready(b) ? (window.botOwl && !b.unfinished ? "the Owl is checking" : "waiting for you") : b.saved ? (b.ended ? "finished, your turn" : "not finished") : b.draft ? "not finished" : "turned down"),
        () => { stopReading(); open(b.id); page.scrollTop = 0; const top = $("bpPage"); page.scrollTop = top.offsetTop - page.offsetTop; openWaiting(b.id); }];
    }), ...finish()]);
  }
  /** The box where the owner picks a book for the bots to write. It shows itself once the server can do it. */
  const finish = () => ($("botPick") && !$("botPick").hidden ? [["Pick a book to write", "To the end, or 8 chapters", () => { tools(); page.scrollTop += $("botPick").getBoundingClientRect().top - page.getBoundingClientRect().top - 8; }]] : []);
  function dots() {
    const n = now();
    sheet("Bot Writing", n ? String(n.book.title || "Untitled novel") : "Only you can see this page.", [
      ["Choose a book", "", list], ...finish(), ["Look for new chapters", "", () => { showToast("Looking for chapters…"); refresh(); }],
      ...(n?.book?.notes?.length ? [["What the checking bots said", "", () => sheet("What the checking bots said", n.book.notes.join(" "), [])]] : []),
      ["Have a bot write", "", () => tools("botRunBox")], ["Go to another page", "", () => sideMenu(true)],
    ]);
  }
  /** The slide-out holds everything that is not the page itself. Called with nothing, it closes. */
  function tools(id) {
    const drawer = $("bpDrawer"), on = !!id;
    if (on === drawer.classList.contains("on") && !on) return;
    drawer.classList.toggle("on", on); drawer.inert = !on; $("bpShade").hidden = !on;
    if (on) { const box = $(id); if (box?.tagName === "DETAILS") box.open = true; const body = drawer.querySelector(".ws-dbody"); body.scrollTop = box && box !== drawer ? box.offsetTop - body.offsetTop - 8 : 0; drawer.querySelector(".ws-link").focus({ preventScroll: true }); }
  }
  const refresh = () => { window.loadBotApprovals(); window.loadBotBooks?.(); };

  /* The bots' books in the Library. The list comes with the wheel's; the words of a book come when it is opened. */
  let fetching = null;
  function library(all) {
    if (!all) return;
    const had = new Map(shelf.map((b) => [b.story_id, b]));
    shelf = all.filter((b) => b.bot).map((b) => {
      const old = had.get(b.story_id), same = old && old.at === b.updated_at;
      return { id: "s" + b.story_id, saved: true, story_id: b.story_id, bot: b.bot, title: b.title, total: b.chapters, words: b.words, ended: b.ended, people: b.people || [], at: b.updated_at, state: "", chapters: old?.chapters || [], loaded: !!old?.loaded, fresh: !!same && old.fresh };
    });
    loaded = true; failed = false; gather(); for (const b of shelf) if (!b.loaded) b.view = null;
    if (!editing) render(); if (!had.size && now()?.view.saved) window.wheelFollows?.(now().view.story_id); fetchBook(); sendKept();
  }
  /** Gets the words of the book on the page, or of the one asked for. True when they are here. */
  async function fetchBook(want) {
    const b = want || now()?.view; if (!b?.saved) return false; if (b.fresh) return true;
    if (fetching) { await fetching; if (b.fresh) return true; }
    let r; const go = botCall({ action: "book", story_id: b.story_id }).catch(() => ({})); fetching = go; try { r = await go; } finally { if (fetching === go) fetching = null; }
    if (!shelf.includes(b)) return false;
    if (Array.isArray(r.data?.chapters)) {
      if (editing?.n.book === b) return false; // The chapter being edited stays as it is.
      b.chapters = r.data.chapters; b.title = r.data.title || b.title; b.loaded = b.fresh = true; b.failed = false; gather();
      for (const each of shelf) if (!each.loaded) each.view = null;
    } else b.failed = !b.loaded;
    if (!editing) { render(); land(); }
    return b.fresh === true;
  }

  // The lists are loaded by bot-approvals.js. This page takes the same books each time they arrive.
  const listBase = renderBotReading;
  renderBotReading = function (...lists) {
    listBase(...lists);
    batches = botReadBooks(...lists).filter((b) => own(b).length); gather(); for (const b of shelf) if (!b.loaded) b.view = null; loaded = true; failed = false; render(); sendKept(); window.renderBotPick?.();
  };
  const loadBase = window.loadBotApprovals;
  window.loadBotApprovals = async function () {
    const before = loaded; loaded = false; if (editing) loaded = before;
    try { await loadBase.apply(this, arguments); } finally {
      if (!editing && !loaded) { failed = !books.length && !!isAdmin; loaded = before; render(); }
    }
  };
  const clearBase = window.clearBotApprovals;
  window.clearBotApprovals = function () { clearBase(); if (editing) { botEditsOpen.delete(editing.key); editing = null; } books = []; batches = []; shelf = []; opened.clear(); loaded = failed = false; shown = ""; render(); };

  const dotsBase = storyDots; storyDots = function () { $("bots").classList.contains("active") ? dots() : dotsBase(); };
  const goBase = go; go = function (page, ...rest) { tools(); goBase(page, ...rest); if (page === "bots") { $("bots").scrollTop = 0; if (editing) show(editing.n.chapter.number); } };
  const botsBase = openBots; openBots = function (storyId) { botsBase(storyId); if (!storyId || !isAdmin) return; if (shelf.some((b) => b.story_id === Number(storyId))) open("s" + Number(storyId)); tools("botRunBox"); };
  $("bpBody").addEventListener("input", () => {
    if (!editing) return;
    const { chapter } = editing.n, kept = keepBotDraft(editing.key, { was: chapter.body, text: $("bpBody").value, tried: chapter.tried, at: Date.now() });
    say(editing, kept ? "Saving…" : "This phone is full. Stay on this page until it says All changes saved.", kept ? "busy" : "warn");
    saveSoon(1500);
  });
  $("bpPrev").addEventListener("click", () => step(-1)); $("bpNext").addEventListener("click", () => step(1)); $("bpBooks").addEventListener("click", list);
  $("bpEdit").addEventListener("click", () => (editing ? saveEdit() : run("edit"))); $("bpTurnDown").addEventListener("click", () => (editing ? cancelEdit() : run("turnDown")));
  $("bpPlay").addEventListener("click", () => run("play")); $("bpApprove").addEventListener("click", () => run("approve")); $("bpAssistant").addEventListener("click", () => run("assistant"));
  $("bpWrite").addEventListener("click", () => tools("botRunBox")); $("bpOptions").addEventListener("click", () => tools("bpDrawer"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") tools(); }); addEventListener("resize", hearAbove);
  render();
  return { refresh: () => { gather(); for (const b of shelf) if (!b.loaded) b.view = null; if (!editing) render(); }, library, open, openWaiting, list, tools, now, get editing() { return !!editing; } };
})();
