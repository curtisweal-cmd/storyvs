/* The Bot Writing page, laid out like the Writing page: one bot chapter at a time on the framed page, the same strip above it and the same bar below.
   Only the owner sees it. The chapters come from botReadBooks(). What the buttons do can be set in window.botPageActions:
   play, approve, turnDown, edit and assistant each get {book, chapter, title, body, el}. can(name, now) returns true, or a sentence saying why not yet. */
window.botPage = (() => {
  const KEEP = "sv_bot_page", actions = () => window.botPageActions || {};
  const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
  let books = [], held = [], loaded = false, failed = false, editing = null, shown = "";
  let at = load(KEEP, null) || {};

  const chaptersOf = (book) => [...book.chapters, ...(book.draft ? [{ ...book.draft, draft: true }] : [])];
  const waiting = (book) => held.find((b) => b.batch_id === book.id && b.status === "reviewed" && b.review_state === "awaiting_approval");
  const nameOf = (chapter) => { const { title } = botReadable(chapter); return title || "Chapter " + chapter.number; };

  /** The chapter on the page. A chapter that is gone gives way to the first one waiting for a yes, then to the newest book. */
  function now() {
    const book = books.find((b) => b.id === at.book) || books.find(waiting) || books[0];
    if (!book) return null;
    const list = chaptersOf(book), chapter = list.find((c) => Number(c.number) === Number(at.number)) || list[0];
    const { title, body } = botReadable(chapter);
    return { book, chapter, list, index: list.indexOf(chapter), title, body, el: $("bpBody") };
  }
  const can = (name, n) => {
    if (!n) return loaded ? "The bots have not written anything yet. Tap Write to start one." : "The chapters are still loading.";
    const own = actions();
    if (own[name]) return own.can ? own.can(name, n) : true;
    if (name === "play") return true;
    if (name === "assistant") return "The Assistant can't change bot chapters yet. Tap Edit to change the words yourself.";
    const batch = waiting(n.book);
    if (batch) return name !== "edit" || Array.isArray(batch.working_state?.chapters) || "This one can't be edited here. Approve it, then edit it on the Writing page.";
    return n.chapter.draft ? "This chapter is a draft. The bot has not finished it yet." : "This story is not ready for your yes. " + n.book.state;
  };

  function status(n) {
    if (editing) return editing.note || "You are editing this chapter.";
    if (!n) return "";
    if (n.chapter.draft) return "Draft. The bot has not finished this chapter.";
    return waiting(n.book) ? "Finished. Waiting for your yes or no." : n.book.state;
  }
  function render() {
    const n = now(), el = $("bpBody");
    $("bpTitle").value = n ? String(n.book.title || "Untitled novel") : "Bot stories";
    $("bpAbout").textContent = n ? (n.book.bot === "contemporary_romance" ? "Romance bot" : "Dark Fantasy bot") : "Only you can see this page";
    const art = coverArt(n?.book.bot === "contemporary_romance" ? "Romance" : "Fantasy", n?.book.id ?? "bots");
    if ($("bpArt").getAttribute("src") !== art) $("bpArt").src = art;
    $("bpNumber").textContent = n ? n.list.length : 0;
    $("bpNumberWord").textContent = n?.list.length === 1 ? "chapter" : "chapters";
    const name = n ? nameOf(n.chapter) : failed ? "Not loaded" : loaded ? "No chapters yet" : "Loading…";
    $("bpPageName").textContent = name; $("bpPageName").className = name.length > 34 ? "longer" : name.length > 17 ? "long" : "";
    if (!editing) {
      // The same words are left alone, so the page does not jump while you read.
      const text = n ? botPlain(n.body) : failed ? "The chapters could not load. They are safe.\n\nTap Books to try again." : loaded ? "The bots have not written anything to read yet.\n\nTap Write to have a bot write a chapter." : "Loading what the bots wrote…";
      const key = n ? n.book.id + ":" + n.chapter.number : "";
      if (el.value !== text) { const top = el.scrollTop; el.value = text; el.scrollTop = key === shown ? top : 0; }
      else if (key !== shown) el.scrollTop = 0;
      shown = key; el.readOnly = true;
      el.dispatchEvent(new Event("scroll")); // The two arrows at the top check again whether there is somewhere to go.
    }
    $("bpWords").textContent = wordCount(el.value && n ? el.value : "").toLocaleString();
    $("bpStatus").textContent = status(n);
    const pill = $("hdBot"), yes = n && waiting(n.book); pill.hidden = !n;
    pill.dataset.state = editing ? "busy" : yes ? "warn" : n?.chapter.draft ? "busy" : "ok";
    pill.querySelector("span").textContent = editing ? "Editing" : yes ? "Your turn" : n?.chapter.draft ? "Draft" : "Written";
    pill.setAttribute("aria-label", "Choose a bot chapter");
    // While you edit, the thin row holds only the two ways out of it.
    $("bpPrev").hidden = $("bpNext").hidden = !!editing; $("bpBooks").hidden = !!editing;
    $("bpEdit").textContent = editing ? "Save changes" : "Edit"; $("bpTurnDown").textContent = editing ? "Cancel" : "Turn down";
    $("bpPrev").classList.toggle("off", !n || n.index === 0); $("bpNext").classList.toggle("off", !n || n.index === n.list.length - 1);
    for (const [id, name] of [["bpEdit", "edit"], ["bpTurnDown", "turnDown"], ["bpApprove", "approve"], ["bpPlay", "play"], ["bpAssistant", "assistant"]])
      $(id).classList.toggle("off", editing ? id === "bpApprove" || id === "bpAssistant" : can(name, n) !== true);
  }
  const botPlain = (text) => String(text).replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1");

  function open(book, number) {
    if (editing) { showToast("Save or cancel your edit first."); return false; }
    at = { book, number }; store(KEEP, at); shown = ""; render(); return true;
  }
  function step(by) {
    const n = now(), next = n?.list[n.index + by];
    if (next) { stopReading(); open(n.book.id, next.number); }
    else if (n) showToast(by < 0 ? "This is the first chapter." : "This is the last chapter so far.");
  }

  function run(name) {
    const n = now(), ok = editing ? "Save or cancel your edit first." : can(name, n);
    if (ok !== true) { showToast(ok); return; }
    if (actions()[name]) return actions()[name](n);
    if (name === "play") return play(n);
    if (name === "edit") return edit(n);
    return decide(name, n);
  }
  function play(n) {
    if (speaking) return stopReading();
    if (!canSpeak && !useAppVoice()) { showToast("Open Storyvs in Chrome to use read aloud."); return; }
    stopReading(); narrationSource = "draft";
    chunks = botPlain(n.body).split(/\n+/).flatMap((p) => splitSentences(p)); chunkInfo = chunks.map(() => ({ role: "narrator" }));
    startSpeaking();
  }
  async function decide(name, n) {
    const yes = name === "approve", count = n.list.length, all = count === 1 ? "this chapter" : "all " + count + " chapters";
    const notes = waiting(n.book).working_state?.review_summary?.needs_attention;
    if (yes && !await askYes("Approve " + all + "?", "They go into the story in your Library. Nothing is published." + (Array.isArray(notes) && notes.length ? " The checker says: " + notes.join(" ") : ""), "Yes, approve", "Not yet")) return;
    await decideBotBatch(n.book.id, yes ? "approve" : "reject"); // Turning down asks its own question.
  }

  /** The same unsaved-words store as the old approval list, so nothing typed is lost when the app closes. */
  function edit(n) {
    const key = n.book.id + ":" + n.chapter.number, draft = botDrafts()[key], el = n.el, was = n.chapter.body;
    editing = { key, n, was, first: draft?.was ?? was }; botEditsOpen.add(key); stopReading();
    el.readOnly = false; el.value = draft ? String(draft.text) : was; el.scrollTop = 0;
    if (draft) editing.note = "These are your words from last time. Tap Save changes to keep them.";
    render(); el.focus({ preventScroll: true });
  }
  function endEdit() { botEditsOpen.delete(editing.key); editing = null; shown = ""; render(); }
  async function saveEdit() {
    const e = editing, el = $("bpBody"), body = el.value.trim();
    if (e.saving) return;
    if (!body) { showToast("The chapter is empty, so it was not saved."); return; }
    if (body !== e.was) {
      e.saving = el.readOnly = true; e.note = "Saving…"; render();
      let why = "";
      try {
        const { data, error } = await sb.functions.invoke("story-bot-decision", { body: { batch_id: e.n.book.id, action: "edit", number: e.n.chapter.number, was: e.was, body } });
        if (error) { try { why = (await error.context.json())?.error; } catch (_) { /* no answer */ } why ||= "No answer from the server. Try again."; }
        else if (!data?.success) why = data?.error || "The change was not confirmed.";
      } catch (_) { why = "No answer from the server. Try again."; }
      e.saving = el.readOnly = false;
      if (why) { e.note = "Not saved. " + why + " Your words are still here."; render(); showToast(e.note); return; }
      const kept = books.find((b) => b.id === e.n.book.id)?.chapters.find((c) => c.number === e.n.chapter.number); if (kept) kept.body = body;
      showToast("Chapter " + e.n.chapter.number + " saved.");
    }
    keepBotDraft(e.key, null); endEdit(); window.loadBotApprovals();
  }
  async function cancelEdit() {
    const e = editing; if (e.saving) return;
    if ($("bpBody").value.trim() !== e.was && !await askYes("Throw away your changes?", "The chapter goes back to how it was.", "Yes, throw them away", "Keep editing")) return;
    keepBotDraft(e.key, null); endEdit();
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
    if (editing) { showToast("Save or cancel your edit first."); return; }
    if (!books.length) { if (failed || loaded) { showToast("Looking for chapters…"); refresh(); } return; }
    sheet("Bot chapters", "Tap one to read it.", books.flatMap((book) => [
      [String(book.title || "Untitled novel"), waiting(book) ? "Waiting for you" : /still working/.test(book.state) ? "Being written" : /rejected/.test(book.state) ? "Turned down" : /Set aside/.test(book.state) ? "Set aside" : "Not finished", null],
      ...chaptersOf(book).map((c) => { const { title, body } = botReadable(c); return ["Chapter " + c.number + (title ? ": " + title : ""), wordCount(body).toLocaleString() + " words" + (c.draft ? ", draft" : ""), () => { stopReading(); open(book.id, c.number); }]; }),
    ]));
  }
  function dots() {
    const n = now();
    sheet("Bot Writing", n ? String(n.book.title || "Untitled novel") : "Only you can see this page.", [
      ["Choose a chapter", "", list], ["Look for new chapters", "", () => { showToast("Looking for chapters…"); refresh(); }],
      ["Have a bot write", "", () => tools("botRunBox")], ["Go to another page", "", () => sideMenu(true)],
    ]);
  }
  /** The slide-out holds everything that is not the page itself. Called with nothing, it closes. */
  function tools(id) {
    const drawer = $("bpDrawer"), on = !!id;
    if (on === drawer.classList.contains("on") && !on) return;
    drawer.classList.toggle("on", on); drawer.inert = !on; $("bpShade").hidden = !on;
    if (on) { const box = $(id); if (box?.tagName === "DETAILS") box.open = true; drawer.querySelector(".ws-dbody").scrollTop = 0; drawer.querySelector(".ws-link").focus({ preventScroll: true }); }
  }
  const refresh = () => window.loadBotApprovals();

  // The lists are loaded by bot-approvals.js. This page takes the same books each time they arrive.
  const listBase = renderBotReading;
  renderBotReading = function (batches, reading) {
    listBase(batches, reading);
    held = batches || []; books = botReadBooks(batches, reading).filter((b) => chaptersOf(b).length); loaded = true; failed = false; render();
  };
  const loadBase = window.loadBotApprovals;
  window.loadBotApprovals = async function () {
    const before = loaded; loaded = false; if (editing) loaded = before;
    try { await loadBase.apply(this, arguments); } finally {
      if (!editing && !loaded) { failed = !books.length && !!isAdmin; loaded = before; render(); }
    }
  };
  const clearBase = window.clearBotApprovals;
  window.clearBotApprovals = function () { clearBase(); if (editing) { botEditsOpen.delete(editing.key); editing = null; } books = []; held = []; loaded = failed = false; shown = ""; render(); };

  const dotsBase = storyDots; storyDots = function () { $("bots").classList.contains("active") ? dots() : dotsBase(); };
  const goBase = go; go = function (page, ...rest) { tools(); goBase(page, ...rest); };
  const botsBase = openBots; openBots = function (storyId) { botsBase(storyId); if (storyId && isAdmin) tools("botRunBox"); };
  $("bpBody").addEventListener("input", () => {
    if (!editing) return;
    const text = $("bpBody").value, kept = keepBotDraft(editing.key, text.trim() === editing.was ? null : { was: editing.first, text, at: Date.now() });
    editing.note = kept ? "" : "This phone is full, so tap Save changes before you close the app."; $("bpStatus").textContent = status();
  });
  $("bpPrev").addEventListener("click", () => step(-1)); $("bpNext").addEventListener("click", () => step(1)); $("bpBooks").addEventListener("click", list);
  $("bpEdit").addEventListener("click", () => (editing ? saveEdit() : run("edit"))); $("bpTurnDown").addEventListener("click", () => (editing ? cancelEdit() : run("turnDown")));
  $("bpPlay").addEventListener("click", () => run("play")); $("bpApprove").addEventListener("click", () => run("approve")); $("bpAssistant").addEventListener("click", () => run("assistant"));
  $("bpWrite").addEventListener("click", () => tools("botRunBox")); $("bpOptions").addEventListener("click", () => tools("botRunBox"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") tools(); });
  render();
  return { refresh, render, open, list, tools, now, get editing() { return !!editing; } };
})();
