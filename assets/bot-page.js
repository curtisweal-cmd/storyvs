/* The Bot Writing page, laid out like the Writing page: one bot chapter at a time on the framed page, the same strip above it and the same bar below.
   Only the owner sees it. The chapters come from botReadBooks(), and what the buttons do is in bot-actions.js. */
window.botPage = (() => {
  const KEEP = "sv_bot_page", { can: allowed, play, approve, approveAll, allOf, turnDown, assistant, save, mark: markOf } = window.botPageActions;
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
    showSaved(editing);
    pill.setAttribute("aria-label", "Choose a bot chapter");
    // While you edit, the thin row holds only the two ways out of it.
    $("bpPrev").hidden = $("bpNext").hidden = !!editing; $("bpBooks").hidden = !!editing;
    $("bpEdit").textContent = editing ? "Done" : "Edit"; $("bpTurnDown").textContent = editing ? "Undo changes" : "Turn down";
    $("bpPrev").classList.toggle("off", !n || n.index === 0); $("bpNext").classList.toggle("off", !n || n.index === n.list.length - 1);
    for (const [id, name] of [["bpEdit", "edit"], ["bpTurnDown", "turnDown"], ["bpApprove", "approve"], ["bpPlay", "play"], ["bpAssistant", "assistant"]])
      $(id).classList.toggle("off", editing ? id === "bpApprove" || id === "bpAssistant" : can(name, n) !== true);
  }
  const botPlain = (text) => String(text).replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1");

  function open(book, number) {
    if (editing) { showToast("Tap Done first, then try again."); return false; }
    at = { book, number }; store(KEEP, at); shown = ""; render(); toChapter(); return true;
  }
  function step(by) {
    const n = now(), next = n?.list[n.index + by];
    if (next) { stopReading(); open(n.book.id, next.number); }
    else if (n) showToast(by < 0 ? "This is the first chapter." : "This is the last chapter so far.");
  }

  function run(name) {
    const n = now(), ok = editing ? "Tap Done first, then try again." : can(name, n);
    if (ok !== true) { showToast(ok); return; }
    if (name === "edit") return edit(n);
    if (name === "play") { toChapter(); play(n); return hearAbove(); }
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
    render(); toChapter(); el.focus({ preventScroll: true });
  }
  function endEdit() { clearTimeout(saveTimer); botEditsOpen.delete(editing.key); editing = null; shown = ""; render(); }

  /* Every change saves by itself a moment after you stop typing. The phone keeps a copy from the first letter until the server has it. */
  let saveTimer = null, waits = 0;
  const saveSoon = (ms) => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, ms); };
  const say = (e, note, state = "warn") => {
    e.note = note; e.state = state;
    if (editing === e) { $("bpStatus").textContent = status(); showSaved(e); }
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
    showToast("Chapter " + e.n.chapter.number + " saved."); endEdit(); window.loadBotApprovals(true);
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
        const cut = key.lastIndexOf(":"), book = books.find((b) => b.id === key.slice(0, cut)), chapter = book?.chapters.find((c) => c.number === Number(key.slice(cut + 1)));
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

  /** The Bot Wheel sits above the chapter. This brings the chapter itself into view. */
  const page = $("bots");
  const wheelSeen = () => page.classList.toggle("wheel-seen", !!$("botWheelTop")?.offsetHeight && page.scrollTop + page.clientHeight < page.scrollHeight - 4);
  const toChapter = () => { if ($("botWheelTop")) page.scrollTop = page.scrollHeight; wheelSeen(); };
  page.addEventListener("scroll", wheelSeen); new ResizeObserver(wheelSeen).observe($("bpPage")); new MutationObserver(wheelSeen).observe(page, { childList: true });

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
    if (on) { const box = $(id); if (box?.tagName === "DETAILS") box.open = true; const body = drawer.querySelector(".ws-dbody"); body.scrollTop = box && box !== drawer ? box.offsetTop - body.offsetTop - 8 : 0; drawer.querySelector(".ws-link").focus({ preventScroll: true }); }
  }
  const refresh = () => window.loadBotApprovals();

  // The lists are loaded by bot-approvals.js. This page takes the same books each time they arrive.
  const listBase = renderBotReading;
  renderBotReading = function (...lists) {
    listBase(...lists);
    books = botReadBooks(...lists).filter((b) => chaptersOf(b).length); loaded = true; failed = false; render(); sendKept();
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
  const goBase = go; go = function (page, ...rest) { tools(); goBase(page, ...rest); if (page === "bots") { $("bots").scrollTop = editing ? $("bots").scrollHeight : 0; wheelSeen(); } };
  const botsBase = openBots; openBots = function (storyId) { botsBase(storyId); if (storyId && isAdmin) tools("botRunBox"); };
  $("bpBody").addEventListener("input", () => {
    if (!editing) return;
    const { chapter } = editing.n, kept = keepBotDraft(editing.key, { was: chapter.body, text: $("bpBody").value, tried: chapter.tried, at: Date.now() });
    say(editing, kept ? "Saving…" : "This phone is full. Stay on this page until it says All changes saved.", kept ? "busy" : "warn");
    $("bpWords").textContent = wordCount($("bpBody").value).toLocaleString(); saveSoon(1500);
  });
  $("bpPrev").addEventListener("click", () => step(-1)); $("bpNext").addEventListener("click", () => step(1)); $("bpBooks").addEventListener("click", list);
  $("bpEdit").addEventListener("click", () => (editing ? saveEdit() : run("edit"))); $("bpTurnDown").addEventListener("click", () => (editing ? cancelEdit() : run("turnDown")));
  $("bpPlay").addEventListener("click", () => run("play")); $("bpApprove").addEventListener("click", () => run("approve")); $("bpAssistant").addEventListener("click", () => run("assistant"));
  $("bpWrite").addEventListener("click", () => tools("botRunBox")); $("bpOptions").addEventListener("click", () => tools("bpDrawer"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") tools(); }); addEventListener("resize", hearAbove);
  render();
  return { refresh: render, open, list, tools, now, get editing() { return !!editing; } };
})();
