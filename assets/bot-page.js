/* The Bot Writing page, laid out like the Writing page: one bot chapter at a time on the framed page, the same strip above it and the same bar below.
   Only the owner sees it. The chapters come from botReadBooks(), and what the buttons do is in bot-actions.js. */
window.botPage = (() => {
  const KEEP = "sv_bot_page", { can: allowed, play, approve, approveAll, allOf, turnDown, assistant, save } = window.botPageActions;
  const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
  let books = [], loaded = false, failed = false, editing = null, shown = "";
  let at = load(KEEP, null) || {};

  const chaptersOf = (book) => [...book.chapters, ...(book.draft ? [{ ...book.draft, draft: true }] : [])];
  const nameOf = (chapter) => { const { title } = botReadable(chapter); return title || "Chapter " + chapter.number; };

  const ready = (book) => allOf(book).length > 0;

  /** The chapter on the page. A chapter that is gone gives way to the first one waiting for a yes, then to the newest book. */
  function now() {
    const book = books.find((b) => b.id === at.book) || books.find(ready) || books[0];
    if (!book) return null;
    const list = chaptersOf(book), chapter = list.find((c) => Number(c.number) === Number(at.number)) || list[0];
    const { title, body } = botReadable(chapter);
    return { book, chapter, list, index: list.indexOf(chapter), title, body, el: $("bpBody") };
  }
  const can = (name, n) => n ? allowed(name, n) : loaded ? "The bots have not written anything yet. Tap Write to start one." : "The chapters are still loading.";

  function status(n) {
    if (editing) return editing.note || "You are editing this chapter.";
    if (!n) return "";
    if (n.chapter.draft) return n.book.running ? "The bot is writing this chapter now." : "Draft. The bot has not finished this chapter.";
    if (n.chapter.turned_down) return "You turned this chapter down. Its words are kept.";
    return can("approve", n) === true ? "Finished. Waiting for your yes or no." : n.book.state;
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
    const pill = $("hdBot"), yes = n && !n.chapter.turned_down && can("approve", n) === true; pill.hidden = !n;
    pill.dataset.state = editing ? "busy" : yes ? "warn" : n?.chapter.draft ? "busy" : "ok";
    pill.querySelector("span").textContent = editing ? "Editing" : yes ? "Your turn" : n?.chapter.draft ? "Draft" : n?.chapter.turned_down ? "Turned down" : "Written";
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
      const { error: why } = await save(e.n.book, e.n.chapter, body);
      e.saving = el.readOnly = false;
      if (why) { e.note = "Not saved. " + why + " Your words are still here."; render(); showToast(e.note); return; }
      showToast("Chapter " + e.n.chapter.number + " saved.");
    }
    keepBotDraft(e.key, null); endEdit(); window.loadBotApprovals(true);
  }
  async function cancelEdit() {
    const e = editing; if (e.saving) return;
    if ($("bpBody").value.trim() !== e.was && !await askYes("Throw away your changes?", "The chapter goes back to how it was.", "Yes, throw them away", "Keep editing")) return;
    keepBotDraft(e.key, null); endEdit();
  }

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
    if (editing) { showToast("Save or cancel your edit first."); return; }
    if (!books.length && !finish().length) { if (failed || loaded) { showToast("Looking for chapters…"); refresh(); } return; }
    sheet("Bot chapters", "Tap one to read it.", [...finish(), ...books.flatMap((book) => [
      [String(book.title || "Untitled novel"), book.running ? "Being written" : ready(book) ? "Waiting for you" : book.draft ? "Not finished" : "Turned down", null],
      ...chaptersOf(book).map((c) => { const { title, body } = botReadable(c); return ["Chapter " + c.number + (title ? ": " + title : ""), wordCount(body).toLocaleString() + " words" + (c.draft ? ", draft" : c.turned_down ? ", turned down" : ""), () => { stopReading(); open(book.id, c.number); }]; }),
    ])]);
  }
  /** Stories the bots can write on to an end. The box shows itself once the server can do it. */
  const finish = () => ($("botFinishBox") && !$("botFinishBox").hidden ? [["Finish a story", "Unfinished stories", () => tools("botFinishBox")]] : []);
  function dots() {
    const n = now();
    sheet("Bot Writing", n ? String(n.book.title || "Untitled novel") : "Only you can see this page.", [
      ["Choose a chapter", "", list], ...finish(), ["Look for new chapters", "", () => { showToast("Looking for chapters…"); refresh(); }],
      ...(n?.book.notes?.length ? [["What the checking bots said", "", () => sheet("What the checking bots said", n.book.notes.join(" "), [])]] : []),
      ["Have a bot write", "", () => tools("botRunBox")], ["Go to another page", "", () => sideMenu(true)],
    ]);
  }
  /** The slide-out holds everything that is not the page itself. Called with nothing, it closes. */
  function tools(id) {
    const drawer = $("bpDrawer"), on = !!id;
    if (on === drawer.classList.contains("on") && !on) return;
    drawer.classList.toggle("on", on); drawer.inert = !on; $("bpShade").hidden = !on;
    if (on) { const box = $(id); if (box?.tagName === "DETAILS") box.open = true; const body = drawer.querySelector(".ws-dbody"); body.scrollTop = box && id !== "botRunBox" ? box.offsetTop - body.offsetTop - 8 : 0; drawer.querySelector(".ws-link").focus({ preventScroll: true }); }
  }
  const refresh = () => window.loadBotApprovals();

  // The lists are loaded by bot-approvals.js. This page takes the same books each time they arrive.
  const listBase = renderBotReading;
  renderBotReading = function (...lists) {
    listBase(...lists);
    books = botReadBooks(...lists).filter((b) => chaptersOf(b).length); loaded = true; failed = false; render();
  };
  const loadBase = window.loadBotApprovals;
  window.loadBotApprovals = async function () {
    const before = loaded; loaded = false; if (editing) loaded = before;
    try { await loadBase.apply(this, arguments); } finally {
      if (!editing && !loaded) { failed = !books.length && !!isAdmin; loaded = before; render(); }
    }
  };
  const clearBase = window.clearBotApprovals;
  window.clearBotApprovals = function () { clearBase(); if (editing) { botEditsOpen.delete(editing.key); editing = null; } books = []; loaded = failed = false; shown = ""; render(); };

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
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") tools(); }); addEventListener("resize", hearAbove);
  render();
  return { refresh: render, open, list, tools, now, get editing() { return !!editing; } };
})();
