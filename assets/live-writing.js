/* Live writing: two bots take turns writing one private story while its author watches, edits, pauses and stops.
 * All of it goes through the story-bot-live function. This file only shows what the server says and sends what was tapped.
 * Words typed here are kept on this device until the server has them. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const draftKey = (id) => "sv_live_draft_" + id;
  let access = null, run = null, ready = true, sections = [], books = [], editing = null, timer = null, asking = false, loadedFor = null, shownStart = "";
  const words = {}; // Section id to { version, raw }: what this page already has.

  /** Makes an element. Text always goes in as text, never as markup. */
  function el(tag, props, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "on") for (const [name, f] of Object.entries(v)) node.addEventListener(name, f);
      else if (k in node && k !== "list") node[k] = v; else node.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) node.append(kid);
    return node;
  }
  async function call(body) {
    if (!sb || !me) return { error: "Log in first." };
    try {
      const { data, error } = await sb.functions.invoke("story-bot-live", { body });
      if (!error) return data;
      let said = null; try { said = await error.context.json(); } catch (_) { /* no answer from the server */ }
      return { error: said?.error || "Could not reach the server. Check your connection and try again.", status: error.context?.status || 0, not_ready: said?.not_ready };
    } catch (_) { return { error: "Could not reach the server. Check your connection and try again.", status: 0 }; }
  }
  const onPage = () => $("live")?.classList.contains("active");
  const open = () => !!run && run.status !== "ended";

  // ---------------------------------------------------------------- who sees it
  async function askAccess() {
    if (!sb || !me) { access = run = null; loadedFor = null; showDoors(); return; }
    if (loadedFor === me.id) return;
    loadedFor = me.id;
    const got = await call({ action: "access" });
    access = got.error ? null : got;
    if (got.error) loadedFor = null;
    showDoors();
    if (access?.allowed && access.ready) { await refresh(); lockEditor(); }
  }
  function showDoors() {
    // Hidden from everyone, the owner too, until it is set up and switched on. It comes back by itself then,
    // and stays while a run is open, so that run can still be stopped.
    const may = !!access?.allowed && access.ready && (access.on || open());
    if ($("rowLive")) $("rowLive").hidden = !may;
    const box = $("liveDoor"); if (!box) return;
    box.hidden = !may;
    $("liveDoorNote").textContent = !access?.ready ? "Not set up yet: the database update has not been run."
      : !access.on ? "Set up, and switched off." : open() ? run.title + ": " + statusLine() : "Two bots take turns, a chapter each, and you can read along, edit, pause and stop.";
  }

  // ---------------------------------------------------------------- what is going on
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  function statusLine() {
    if (!run) return "";
    if (run.status === "ended") return run.reason || "Finished.";
    if (run.status === "paused") return run.reason || "Paused.";
    if (run.status === "waiting") return (run.reason || "Waiting.") + (/free AI/.test(run.reason || "") ? " Next try at " + clock(run.next_step_at) + "." : "");
    if (run.reason) return run.reason;
    return run.now + (/^Writing/.test(run.now) ? " · " + run.next_writer : "") + "…";
  }
  async function refresh() {
    if (asking || !me) return;
    asking = true;
    try {
      const got = await call({ action: "state", known: Object.fromEntries(Object.entries(words).map(([id, w]) => [id, w.version])) });
      if (got.error) { ready = !got.not_ready; if (onPage()) note(got.not_ready ? "" : got.error); return; }
      note("");
      const was = run?.run_id + "|" + run?.status + "|" + run?.written;
      ready = true; run = got.run; sections = got.sections || [];
      if (access && got.on !== undefined) access.on = got.on;
      for (const s of sections) if (s.raw !== undefined) words[s.id] = { version: s.version, raw: s.raw };
      if (was !== run?.run_id + "|" + run?.status + "|" + run?.written && typeof loadCloud === "function" && was !== "undefined|undefined|undefined") Promise.resolve(loadCloud()).catch(() => {});
    } finally { asking = false; }
    showDoors(); lockEditor(); if (onPage()) draw();
  }
  function note(text) { const n = $("lvNote"); if (n) { n.textContent = text; n.hidden = !text; } }
  function tick() {
    clearTimeout(timer);
    if (!onPage()) return;
    timer = setTimeout(async () => { if (!document.hidden) await refresh(); tick(); }, open() ? 5000 : 20000);
  }

  // ---------------------------------------------------------------- the page
  window.openLiveWriting = async function () {
    const page = $("live");
    if (!page.dataset.made) {
      page.dataset.made = "1";
      page.append(
        el("div", { className: "pg-h" }, el("h2", {}, "Live writing")),
        el("div", { id: "lvBar", className: "lv-bar", hidden: true },
          el("div", { className: "lv-now", role: "status" }, el("b", { id: "lvTitle" }), el("span", { id: "lvStatus" })),
          el("progress", { id: "lvProgress", max: 1, value: 0 }),
          el("div", { className: "lv-acts" },
            el("button", { type: "button", id: "lvPause", className: "btn", on: { click: pauseOrCarryOn } }, "Pause"),
            el("button", { type: "button", id: "lvStop", className: "btn ghost", on: { click: stop } }, "Stop"),
            el("button", { type: "button", id: "lvRead", className: "btn", hidden: true, on: { click: () => { const s = findStory("db" + run.story_id); if (s) openStory(s.id); else showToast("Your stories are still loading. Try again in a moment."); } } }, "Read the story"))),
        el("p", { id: "lvNote", className: "lv-note", role: "alert", hidden: true }),
        el("div", { id: "lvFix", className: "lv-fix", hidden: true }),
        el("div", { id: "lvBook" }), el("div", { id: "lvStart" }));
    }
    if (!me) { $("lvStart").replaceChildren(el("p", {}, "Log in to use live writing."), el("button", { type: "button", className: "btn", on: { click: () => go("settings") } }, "Log in")); return; }
    if (!access) { loadedFor = null; await askAccess(); }
    await refresh(); draw(); tick();
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden && onPage()) { refresh(); tick(); } });

  function draw() {
    const bar = $("lvBar"); if (!bar) return;
    bar.hidden = !run;
    if (run) {
      $("lvTitle").textContent = run.title; $("lvStatus").textContent = statusLine();
      $("lvProgress").max = run.planned; $("lvProgress").value = run.written; $("lvProgress").title = run.written + " of " + run.planned + " chapters";
      $("lvProgress").setAttribute("aria-label", run.written + " of " + run.planned + " chapters written");
      $("lvPause").hidden = $("lvStop").hidden = !open(); $("lvRead").hidden = open() || !run.story_id;
      $("lvPause").textContent = run.status === "paused" ? "Carry on" : "Pause";
      bar.dataset.state = run.status;
    }
    const off = sections.filter((s) => s.flags?.may_not_match && !s.by_you && !s.fix_asked && s.state === "done");
    $("lvFix").hidden = !open() || !off.length;
    if (off.length) $("lvFix").replaceChildren(
      el("span", {}, off.length === 1 ? "Chapter " + off[0].number + " may not match your change." : off.length + " later chapters may not match your change."),
      el("button", { type: "button", className: "btn secondary", on: { click: fixLater } }, "Have the bots fix " + (off.length === 1 ? "it" : "them")));
    drawBook(); drawStart();
  }

  /** Only a chapter that changed is drawn again, so the page does not jump while it is being read. */
  function drawBook() {
    const book = $("lvBook"), keep = new Set();
    let last = null;
    for (const s of sections) {
      if (s.state === "planned" && !s.can_edit) continue;
      const id = "lvSec" + s.id; keep.add(id);
      const key = JSON.stringify([s.version, s.state, s.held, s.flags, s.fix_asked, s.checker, run.status === "ended", s.can_edit]);
      let node = $(id);
      if (!node || (node.dataset.key !== key && editing !== s.id)) {
        const made = editing === s.id && node ? node : chapter(s); made.id = id; made.dataset.key = key;
        if (node) node.replaceWith(made); else if (last) last.after(made); else book.prepend(made);
        node = made;
      }
      last = node;
    }
    for (const node of [...book.children]) if (!keep.has(node.id) && node.id !== "lvNext" && node.id !== "lvSec" + editing) node.remove();
    const planned = open() ? sections.filter((s) => s.state === "planned" && !s.can_edit).slice(0, 5) : [];
    let next = $("lvNext"); if (!next) { next = el("div", { id: "lvNext", className: "lv-next" }); book.append(next); }
    next.hidden = !planned.length;
    next.replaceChildren(el("b", {}, "Coming next"), ...planned.map((s) => el("span", {}, "Chapter " + s.number + (s.title ? " · " + s.title : ""))));
    book.append(next);
  }
  const splitHead = (s, raw) => { const m = raw.match(/^[\s#*]*(chapter\s[^\n]{0,110})\n*/i); return { head: m ? m[1].replace(/[*#]+/g, "").trim() : s.number ? "Chapter " + s.number + (s.title ? " — " + s.title : "") : "Before chapter 1", body: m ? raw.slice(m[0].length) : raw }; };
  function chapter(s) {
    const raw = words[s.id]?.raw || "", { head, body } = splitHead(s, raw);
    const who = [
      s.writers.length ? "Written by " + (s.by_you ? "you and " : "") + s.writers.join(" and ") : s.by_you ? "Your words" : "",
      s.checker ? "checked by " + s.checker + (s.score ? " (" + Math.round(s.score) + " out of 100)" : "") : "", s.words ? s.words.toLocaleString() + " words" : "",
    ].filter(Boolean).join(" · ");
    return el("article", { className: "lv-ch" },
      el("h3", {}, head),
      raw ? el("div", { className: "lv-prose" }, ...body.split(/\n{2,}/).filter((p) => p.trim()).map((p) => el("p", {}, p.trim()))) : el("p", { className: "small" }, "The first draft is being checked. You can open it now if you want it."),
      s.flags?.needs_a_look && el("p", { className: "lv-flag" }, el("b", {}, "Needs a look. "), s.flags.why || "It did not pass its check."),
      s.flags?.may_not_match && el("p", { className: "lv-flag" }, el("b", {}, s.fix_asked ? "The bots will fix this. " : "May not match your change to chapter " + s.flags.may_not_match + ". ")),
      s.state === "writing" && !s.held && open() && el("p", { className: "lv-flag soft" }, "The bots are finishing this chapter."),
      el("div", { className: "lv-foot" }, el("span", {}, who), open() && el("button", { type: "button", className: "btn secondary", on: { click: () => edit(s.id) } }, s.held ? "Go on editing" : "Edit")));
  }

  // ---------------------------------------------------------------- editing one chapter
  const readDraft = (id) => { try { return JSON.parse(localStorage.getItem(draftKey(id))); } catch (_) { return null; } };
  const keepDraft = (id, version, raw) => { try { localStorage.setItem(draftKey(id), JSON.stringify({ version, raw })); return true; } catch (_) { return false; } };
  const dropDraft = (id) => { try { localStorage.removeItem(draftKey(id)); } catch (_) { /* storage blocked */ } };
  async function edit(id) {
    if (editing && editing !== id) { showToast("Finish the chapter you have open first."); $("lvSec" + editing)?.scrollIntoView({ block: "start" }); return; }
    const got = await call({ action: "open", section_id: id });
    if (got.error) { showToast(got.error); return; }
    words[id] = { version: got.version, raw: got.raw }; editing = id;
    editor(id, got.version, got.raw); refresh();
  }
  function editor(id, version, raw) {
    const old = $("lvSec" + id), kept = readDraft(id); let base = raw, at = version, busy = false;
    const area = el("textarea", { className: "field lv-edit", value: kept && kept.version === version ? kept.raw : raw, spellcheck: true, "aria-label": "Chapter text" });
    const say = el("p", { className: "small lv-say", role: "status" }), copies = el("div", { className: "lv-copies" });
    const typed = () => { if (area.value === base) { dropDraft(id); say.textContent = "Saved."; } else say.textContent = keepDraft(id, at, area.value) ? "Not saved yet. Your words are kept on this device." : "Not saved yet. Tap Save."; };
    area.addEventListener("input", typed);
    const bringBack = (label, text) => el("button", { type: "button", className: "btn ghost", on: { click: () => { area.value = text; typed(); } } }, label);
    /** True when the server has every word in the box. */
    async function save() {
      if (area.value === base) return true;
      const sent = area.value, got = await call({ action: "save", section_id: id, version: at, raw: sent });
      if (got.error) { keepDraft(id, at, area.value); say.textContent = got.error + " Your words are kept on this device."; return false; }
      base = got.raw; at = got.version; words[id] = { version: at, raw: base };
      if (!got.saved) {
        area.value = base; dropDraft(id);
        copies.replaceChildren(bringBack("Put my words back", sent)); say.textContent = "This chapter was saved somewhere else, and that newer copy is shown now. Nothing of yours was overwritten.";
        return false;
      }
      if (area.value === sent) dropDraft(id); else keepDraft(id, at, area.value);
      say.textContent = area.value === sent ? "Saved." : "Saved. The words you typed since are kept on this device."; return true;
    }
    const doing = (f) => async () => { if (busy) return; busy = true; box.classList.add("busy"); try { await f(); } finally { busy = false; box.classList.remove("busy"); } };
    const giveBack = (finished) => doing(async () => {
      if (!await save()) return;
      const got = await call({ action: "release", section_id: id, finished });
      if (got.error) { say.textContent = got.error; return; }
      editing = null; $("lvSec" + id).dataset.key = ""; showToast(finished ? "Done. The bots go on from here." : "The bots will finish this chapter and keep every word of yours."); await refresh();
    });
    async function showCopies() {
      const got = await call({ action: "versions", section_id: id });
      if (got.error) { say.textContent = got.error; return; }
      const name = { import: "As it was at the start", owner: "Saved by you", bot: "Written by a bot" };
      copies.replaceChildren(...got.versions.map((v) => el("button", { type: "button", className: "btn ghost", on: { click: doing(async () => {
        const one = await call({ action: "versions", section_id: id, version: v.version });
        if (typeof one.raw !== "string") { say.textContent = one.error || "That copy could not be opened."; return; }
        area.value = one.raw; typed(); say.textContent = "That copy is in the box. Tap Save to keep it.";
      }) } }, name[v.editor] + " · " + new Date(v.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) + " · " + v.words.toLocaleString() + " words")));
    }
    const box = el("article", { className: "lv-ch lv-open", id: "lvSec" + id },
      el("p", { className: "small" }, "This chapter is yours until you hand it back. The bots will not touch it."),
      area, say,
      el("div", { className: "lv-acts" },
        el("button", { type: "button", className: "btn", on: { click: doing(save) } }, "Save"),
        el("button", { type: "button", className: "btn secondary", on: { click: giveBack(true) } }, "It’s finished"),
        el("button", { type: "button", className: "btn secondary", on: { click: giveBack(false) } }, "Bots, finish it"),
        el("button", { type: "button", className: "btn ghost", on: { click: doing(showCopies) } }, "Earlier copies")),
      copies);
    if (kept && kept.version !== version && kept.raw !== raw) { copies.append(bringBack("Put back the words you typed here earlier", kept.raw)); say.textContent = "This chapter has changed since you last typed here."; } else typed();
    if (old) old.replaceWith(box); else $("lvBook").append(box);
    box.scrollIntoView({ block: "start" });
  }

  // ---------------------------------------------------------------- the buttons
  async function act(body, button) {
    button.disabled = true;
    try { const got = await call(body); if (got.error) { showToast(got.error); return null; } await refresh(); return got; } finally { button.disabled = false; }
  }
  async function pauseOrCarryOn() { await act({ action: run.status === "paused" ? "carry_on" : "pause", run_id: run.run_id }, $("lvPause")); }
  async function stop() {
    const typing = editing && readDraft(editing);
    if (typing) { showToast("Save the chapter you have open first."); return; }
    if (!confirm("Stop the bots for good? Every chapter written so far stays in your story, and you can edit it on the Writing page.")) return;
    if (await act({ action: "stop", run_id: run.run_id }, $("lvStop"))) { if (editing) { $("lvSec" + editing)?.remove(); editing = null; } draw(); }
  }
  async function fixLater() { const b = $("lvFix").querySelector("button"); const got = await act({ action: "fix_later", run_id: run.run_id }, b); if (got) showToast(got.chapters === 1 ? "The bots will fix 1 chapter." : "The bots will fix " + got.chapters + " chapters."); }

  // ---------------------------------------------------------------- starting
  async function drawStart() {
    const host = $("lvStart"); host.hidden = open();
    if (open()) { shownStart = ""; return; }
    const why = !access ? "Live writing could not be reached. Try again in a minute." : !access.allowed ? "Live writing is not open to everyone yet." : !access.ready || !ready ? "Live writing is not set up yet. The database update has to be run first."
      : !access.on ? "Live writing is set up, and switched off." : access.writers.length < 3 ? "Live writing needs three working bots: two to write and one to check. Their keys are missing." : "";
    const key = me.id + "|" + why + "|" + (run?.run_id || "");
    if (shownStart === key) return;
    shownStart = key;
    if (why) { host.replaceChildren(el("div", { className: "profilebox lv-start" }, el("p", {}, why))); return; }
    const got = await call({ action: "books" }); books = got.books || [];
    if (open() || shownStart !== key) return;
    const field = (label, input, hint) => el("label", { className: "lv-field" }, el("span", {}, label), input, hint && el("span", { className: "small" }, hint));
    const pick = (list, value) => { const s = el("select", { className: "field" }, ...list.map(([v, t]) => el("option", { value: v }, t))); s.value = value; return s; };
    const genres = [...($("storyGenre")?.options || [])].map((o) => o.value).filter(Boolean);
    const story = pick([["", "A new story"], ...books.map((b) => [String(b.story_id), b.title + " (" + b.words.toLocaleString() + " words)"])], "");
    const title = el("input", { className: "field", maxLength: 200, placeholder: "The bots pick one if you leave this empty" });
    const genre = pick((genres.length ? genres : ["Fantasy", "Romance", "Mystery"]).map((g) => [g, g]), genres.includes("Fantasy") ? "Fantasy" : genres[0] || "Fantasy");
    const chapters = el("input", { className: "field", type: "number", inputMode: "numeric", min: 1, max: access.max_chapters, value: Math.min(3, access.max_chapters) });
    const w = access.words, sizes = [...new Set([w.min, w.usual, 3000, 3500, 4000, w.max])].filter((n) => n >= w.min && n <= w.max).sort((a, b) => a - b);
    const length = pick(sizes.map((n) => [n, "About " + n.toLocaleString() + " words"]), w.usual);
    const direction = el("textarea", { className: "field", maxLength: 3000, rows: 4, placeholder: "Who it is about, what happens, how it should feel. The bots must follow this." });
    const names = access.writers.map((b) => [b.id, b.name]), one = pick(names, access.first), two = pick(names, access.second);
    const paid = el("input", { type: "checkbox" });
    const onlyNew = [field("Title", title), field("Genre", genre)];
    const say = el("p", { className: "small", role: "status" });
    const button = el("button", { type: "button", className: "btn", on: { click: begin } }, "Start the bots");
    story.addEventListener("change", () => onlyNew.forEach((f) => { f.hidden = !!story.value; }));
    async function begin() {
      if (one.value === two.value) { say.textContent = "Pick two different writers."; return; }
      const n = Number(chapters.value); if (!Number.isInteger(n) || n < 1 || n > access.max_chapters) { say.textContent = "Pick from 1 to " + access.max_chapters + " chapters."; return; }
      button.disabled = true; say.textContent = "Starting…";
      try {
        if (typeof flushWriting === "function") { flushWriting(); if (typeof autosavePromise !== "undefined") await Promise.race([Promise.resolve(autosavePromise).catch(() => {}), new Promise((r) => setTimeout(r, 6000))]); }
        const made = await call({ action: "start", story_id: story.value || null, title: title.value, genre: genre.value, chapters: n, words: Number(length.value), writer_a: one.value, writer_b: two.value, paid: paid.checked, wheel: { direction: direction.value } });
        if (made.error) { say.textContent = made.error; return; }
        for (const id of Object.keys(words)) delete words[id];
        $("lvBook").replaceChildren(); showToast("The bots have started. You can close the app."); await refresh(); tick(); scrollTo({ top: 0 });
      } finally { button.disabled = false; }
    }
    host.replaceChildren(el("div", { className: "profilebox lv-start" },
      el("h3", {}, run ? "Start another" : "Start the bots"),
      el("p", { className: "small" }, "Two bots take turns, a chapter each, and a third checks every chapter. Chapters go into your private story as they pass, about 10 minutes each. Nothing is published."),
      field("Story", story), ...onlyNew,
      el("div", { className: "lv-two" }, field("Chapters to write", chapters, "Up to " + access.max_chapters + "."), field("Chapter length", length)),
      field("What should happen? (optional)", direction),
      el("div", { className: "lv-two" }, field("First writer", one), field("Second writer", two)),
      access.paid_ready ? el("label", { className: "lv-check" }, paid, el("span", {}, "Use paid Google AI when the free bots are out, up to $" + (access.paid_day_cents / 100).toFixed(0) + " a day and inside your monthly limit.")) : el("p", { className: "small" }, "This uses free AI only. When it runs out for the day, the bots wait and carry on by themselves."),
      button, say));
  }

  // ---------------------------------------------------------------- the Writing page, while the bots have that story
  function lockEditor() {
    const body = $("storyBody"); if (!body) return;
    const mine = open() && typeof editingId !== "undefined" && editingId === "db" + run.story_id;
    let bar = $("lvLock");
    if (mine) {
      if (!bar) { bar = el("div", { id: "lvLock", className: "lv-lock" }, el("span", {}, "The bots are writing this story."), el("button", { type: "button", className: "btn", on: { click: () => go("live") } }, "Open Live writing")); body.before(bar); }
      bar.hidden = false; body.readOnly = true; body.dataset.live = "1";
    } else if (body.dataset.live) { delete body.dataset.live; if (body.dataset.waiting !== "1") body.readOnly = false; if (bar) bar.hidden = true; }
  }
  for (const name of ["editStory", "go", "clearEditor"]) {
    const was = window[name]; if (typeof was !== "function") continue;
    window[name] = function (...args) { const out = was.apply(this, args); lockEditor(); return out; };
  }
  // Runs each time someone signs in or out.
  const wasCheck = window.checkAdmin;
  if (typeof wasCheck === "function") window.checkAdmin = function (...args) { const out = wasCheck.apply(this, args); askAccess(); return out; };
  setTimeout(askAccess, 1500);
})();
