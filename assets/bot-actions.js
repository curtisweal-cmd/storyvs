/* What the buttons on a bot's chapter do: listen, approve, turn down, fix and the Assistant.
   Only the owner sees any of this, and the server checks that again on every tap. Nothing here publishes or deletes.
   A page hands over {book, chapter, title, body}, with book and chapter as botReadBooks() makes them. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const el = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };
  const button = (text, style, act) => { const b = el("button", "btn " + style, text); b.type = "button"; b.addEventListener("click", act); return b; };
  const MOST = 10;
  const open = (book) => book.chapters.filter((c) => !c.turned_down).sort((a, b) => a.number - b.number);
  const span = (list) => list.length === 1 ? "chapter " + list[0].number : "chapters " + list[0].number + " to " + list[list.length - 1].number;
  const cap = (text) => text[0].toUpperCase() + text.slice(1);

  /** True once the server says the Owl approves the chapters. The Approve buttons are gone then. */
  const owl = () => window.botOwl === true;
  const gone = (book) => !book.saved && !!window.botStoryGone?.(book.story_id);
  /** Why a button cannot be used on this chapter, in plain words, or true when it can. */
  function can(name, { book, chapter }) {
    if (name === "play") return true;
    // A chapter that is in the owner's private book already.
    if (book.saved) return name === "approve" ? "This chapter is already in your private book. Nothing is published." : name === "turnDown" ? "This chapter is in your book. Tap Edit to change it." : true;
    if (gone(book)) return "This story was deleted or published, so nothing can be added to it. The words stay here to read.";
    if (name === "approve" && owl()) return "The Owl checks and approves the chapters. You do not have to do anything.";
    if (!window.botDecideReady) return "This is not ready yet. Close Storyvs, open it again and try once more.";
    if (chapter.draft) return book.running ? "The bot is still writing this chapter." : "This chapter is not finished, so it can't be " + (name === "approve" ? "approved" : name === "turnDown" ? "turned down" : "changed") + " yet. The bot stopped part way through it.";
    if (book.running) return "The bots are still working on this book. Tap Pause first, or wait until they finish.";
    if (name === "turnDown" && chapter.turned_down) return "You already turned this chapter down." + (owl() ? "" : " Approve still adds it.");
    return true;
  }

  let busy = false;
  async function send(book, decision, chapters) {
    if (busy) return { error: "Still working on your last tap.", again: true };
    busy = true;
    try {
      // A phone that loses its signal can wait for an answer forever, and every later save would wait behind it.
      // The server only takes words that follow on from what it has, so a late arrival can't undo a newer save.
      let clock; const late = new Promise((_, no) => { clock = setTimeout(() => no(new Error("no answer")), window.botAnswerWait || (decision === "edit" ? 20000 : 60000)); });
      const { data, error } = await Promise.race([sb.functions.invoke("story-bot", { body: book.saved ? { action: "save_chapter", story_id: book.story_id, ...chapters[0] } : { action: "decide", batch_id: book.id, decision, chapters } }), late]).finally(() => clearTimeout(clock));
      if (error) {
        let said = ""; try { said = (await error.context.json())?.error; } catch (_) { /* no answer */ }
        const status = Number(error.context?.status) || 0;
        // No answer, or a server that is only busy: worth another try. A plain "no" is not.
        return { error: said || "No answer from the server. Check your signal, then try again.", again: !status || status >= 500 || !said, status };
      }
      return data?.success ? data : { error: data?.error || "That was not confirmed. Refresh and look again." };
    } catch (_) { return { error: "No answer from the server. Check your signal, then try again.", again: true }; }
    finally { busy = false; }
  }
  const words = (list) => list.map((c) => ({ number: c.number, was: c.body }));
  async function reload(library) {
    await window.loadBotApprovals?.(true); window.loadBotBooks?.();
    if (library && typeof refreshLibrary === "function") await refreshLibrary().catch(() => {});
    if (typeof showBotStatus === "function") showBotStatus();
    window.botPage?.refresh?.();
  }
  const unsaved = (book, list) => { const kept = botDrafts(); return list.find((c) => kept[book.id + ":" + c.number]); };
  /** A paused batch has more to do. Deciding on it ends that. */
  const ends = (book) => book.unfinished ? " The bots stop working on this batch, and its other chapters wait here for you." : "";

  async function approveThese(book, list) {
    const first = list[0].number, last = list[list.length - 1].number, dirty = unsaved(book, list);
    if (dirty) { showToast("You have an unsaved edit in chapter " + dirty.number + ". Save or cancel it first."); return false; }
    const missing = book.chapters.filter((c) => c.turned_down && c.number < last && !list.includes(c) && c.number >= (open(book)[0]?.number ?? 1) - 1).map((c) => c.number);
    const where = book.story_id ? "It goes at the end of this story in your Library." : "This starts the book in your Library.";
    const gap = missing.length ? " You turned down chapter " + missing.join(" and ") + ", so the story will skip it." : "";
    if (!await askYes("Add " + span(list) + " to " + book.title + "?", where + " It stays private. Nothing is published." + gap + ends(book), list.length === 1 ? "Yes, approve chapter " + first : "Yes, approve all " + list.length, "Not yet")) return false;
    const r = await send(book, "approve", words(list));
    showToast(r.error ? r.error : r.message);
    await reload(!r.error);
    return !r.error;
  }
  async function approve(now) {
    const ok = can("approve", now); if (ok !== true) { showToast(ok); return false; }
    const { book, chapter } = now;
    if (chapter.turned_down) return approveThese(book, [chapter]);
    const upTo = open(book).filter((c) => c.number <= chapter.number);
    if (upTo.length > MOST) { showToast("Approve the earlier chapters first. You can do up to " + MOST + " at once."); return false; }
    if (upTo.length > 1 && !await askYes("Chapter " + upTo[0].number + " comes first", "Chapters go into the story in order. You can approve " + span(upTo) + " together, or go back and decide on the earlier ones first.", "Approve them together", "Go back")) return false;
    return approveThese(book, upTo);
  }
  const allOf = (book) => (book.running || gone(book) ? [] : open(book).slice(0, MOST));
  function approveAll(book) {
    const list = allOf(book), ok = list.length ? can("approve", { book, chapter: list[0] }) : "There is nothing to approve in this book yet.";
    if (ok !== true) { showToast(ok); return Promise.resolve(false); }
    return approveThese(book, list);
  }
  async function turnDown(now) {
    const ok = can("turnDown", now); if (ok !== true) { showToast(ok); return false; }
    const { book, chapter } = now, later = open(book).filter((c) => c.number > chapter.number);
    const follow = later.length ? " " + cap(span(later)) + (later.length === 1 ? " was" : " were") + " written to follow it, so " + (later.length === 1 ? "it" : "they") + " may not fit any more." : "";
    if (!await askYes("Turn down chapter " + chapter.number + "?", "It is not added to your story. Its words are kept here" + (owl() ? "." : ", and you can still approve it later.") + follow + ends(book), "Yes, turn it down", "Not now")) return false;
    const r = await send(book, "turn_down", words([chapter]));
    showToast(r.error ? r.error : r.message);
    await reload(false);
    return !r.error;
  }
  /** A short mark for a text, so every try can be remembered without keeping a copy of each. */
  const textMark = (text) => { let h = 5381, k = 52711; const t = String(text).trim(); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h = (h * 33) ^ c; k = (k * 31 + c) | 0; } return t.length + "." + (h >>> 0).toString(36) + "." + (k >>> 0).toString(36); };
  /** The chapter as the server has it now, or null when it can't be read. */
  async function onServer(book, chapter) {
    if (book.saved) {
      const { data } = await sb.functions.invoke("story-bot", { body: { action: "book", story_id: book.story_id } }).catch(() => ({}));
      return data?.chapters?.find((c) => c.number === chapter.number)?.body.trim() ?? null;
    }
    const { data } = await sb.functions.invoke("story-bot", { body: { action: "list" } }).catch(() => ({}));
    const found = data?.batches && botReadBooks(data.batches, data.reading, data.decided).find((b) => b.id === book.id)?.chapters.find((c) => c.number === chapter.number);
    return found ? found.body.trim() : null;
  }
  /** Saves the owner's own words into the chapter. Answers {error} in plain words, or {success}. */
  async function save(book, chapter, text) {
    const ok = can("edit", { book, chapter }); if (ok !== true) return { error: ok };
    const put = (was) => send(book, "edit", [{ number: chapter.number, was, body: text }]);
    chapter.tried = [...new Set([...(chapter.tried || []), textMark(text)])];
    let r = await put(chapter.body);
    // An answer can get lost after the words did arrive. Then the server holds something sent from here, and it is safe to go on from that.
    if (r.status === 409 && chapter.tried.length > 1) {
      const there = await onServer(book, chapter);
      if (there === null) return { ...r, again: true };
      if (chapter.tried.includes(textMark(there))) r = await put(there);
    }
    if (!r.error) { chapter.body = text.trim(); delete chapter.tried; }
    return r;
  }

  /* ---- Read aloud, with the words following along in a small box ---- */
  let hearing = null;
  function hearBox() {
    let box = $("botHear"); if (box) return box;
    box = el("div", "bot-hear"); box.id = "botHear"; box.hidden = true; box.setAttribute("role", "region"); box.setAttribute("aria-label", "The words being read");
    const text = el("div", "bot-hear-text"), row = el("div", "bot-hear-row");
    text.addEventListener("click", (e) => { const i = Number(e.target.dataset?.i); if (e.target.dataset?.i !== undefined) { readFrom(i); narrationSource = "bot"; box.hidden = false; setPlayLabel(); } });
    row.append(button("Approve", "", () => { if (hearing) approve(hearing); }), button("Hide the words", "secondary", () => { box.hidden = true; }));
    box.append(el("b", "bot-hear-title"), text, row); document.body.append(box);
    return box;
  }
  function play(now) {
    if (hearing && readerActive && narrationSource === "bot" && hearing.book.id === now.book.id && hearing.chapter.number === now.chapter.number) {
      // A phone can take a few seconds to start its voice. A second tap in that time used to stop it before it said a word.
      if (speaking && !voiceBegan) showToast("The voice is starting. Turn up your media volume if you hear nothing.");
      else playPause();
      hearBox().hidden = false; return;
    }
    if (!canSpeak && !useAppVoice()) { showToast("Open Storyvs in Chrome to use read aloud."); return; }
    const plain = String(now.body || "").replace(/[*#]+/g, "").trim();
    if (!plain) { showToast("There are no words to read yet."); return; }
    const synth = window.speechSynthesis, wasTalking = !!(synth && (synth.speaking || synth.pending));
    stopReading(); narrationSource = "bot"; hearing = now; window.botHearTitle = now.book.title + ", chapter " + now.chapter.number;
    chunks = []; const box = hearBox(), text = box.querySelector(".bot-hear-text"); text.replaceChildren();
    for (const line of plain.split(/\n+/)) {
      const p = el("p");
      for (const part of splitSentences(line)) { const s = el("span", "", part + " "); s.dataset.i = chunks.length; chunks.push(part); p.append(s); }
      if (p.firstChild) text.append(p);
    }
    chunkInfo = chunks.map(() => ({ role: "narrator" }));
    box.querySelector(".bot-hear-title").textContent = "Chapter " + now.chapter.number + (now.title ? ": " + now.title : "");
    const go = box.querySelector(".bot-hear-row .btn"); go.hidden = can("approve", now) !== true; go.textContent = "Approve chapter " + now.chapter.number;
    box.hidden = false;
    // Android drops a voice that starts in the same moment another one is stopped.
    if (wasTalking) setTimeout(() => { if (hearing === now && !readerActive) { startSpeaking(); hearBox().hidden = false; } }, 180); else startSpeaking();
    setTimeout(() => { if (hearing === now && speaking && !voiceBegan) showToast("Starting the voice…"); }, 1500);
  }
  const markBefore = mark; mark = function (i) {
    markBefore(i);
    const text = $("botHear")?.querySelector(".bot-hear-text"); if (!text || narrationSource !== "bot") return;
    text.querySelector(".now")?.classList.remove("now");
    const s = i >= 0 && text.querySelector('[data-i="' + i + '"]');
    if (s) { s.classList.add("now"); text.scrollTop = Math.max(0, s.offsetTop - text.offsetTop - text.clientHeight / 3); }
  };
  const controlsBefore = updateAssistantReadControls; updateAssistantReadControls = function () {
    controlsBefore();
    const mine = readerActive && narrationSource === "bot", said = $("bpPlay") && [...$("bpPlay").childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).pop();
    if (said) said.data = !mine ? "Read aloud" : speaking ? "Pause" : "Resume";
    if ((!readerActive || narrationSource !== "bot") && $("botHear")) $("botHear").hidden = true;
  };

  /* ---- The Assistant, for one chapter. The same menu as on the Writing page, and a change is saved only when it is tapped. ---- */
  let help = null;
  function assistant(now) {
    const ok = can("assistant", now); if (ok !== true) { showToast(ok); return; }
    if (help && help.now.book.id === now.book.id && help.now.chapter === now.chapter) { help.menu.style.display = help.menu.style.display === "none" ? "block" : "none"; return; }
    help?.menu.remove();
    if (typeof toggleWriterMenu === "function") toggleWriterMenu(false);
    const menu = el("div", "writer-float-menu bot-help"); menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", "Storyvs assistant");
    const me = help = { now, menu, text: now.body, talk: [], undo: [], working: false };
    const top = el("div", "assistant-top"), head = el("div", "assistant-head"), names = el("div");
    names.append(el("strong", "", "✦ Storyvs Assistant"), el("div", "small", "Chapter " + now.chapter.number + " of " + now.book.title));
    const shut = button("Minimize", "", () => { menu.style.display = "none"; }); shut.className = "assistant-close"; head.append(names, shut);
    const undo = button("↶ Undo last change", "secondary", () => { const last = me.undo.pop(); if (last !== undefined) put(last, true); }); undo.disabled = true;
    const undoRow = el("div", "ws-undo"); undoRow.append(undo); top.append(head, undoRow);
    const log = el("div", "chat-log"); log.hidden = true; log.setAttribute("role", "log");
    const ask = el("div", "chat-ask"), box = el("textarea", "field"); box.rows = 2; box.maxLength = 1000; box.setAttribute("aria-label", "Talk to the assistant"); box.placeholder = "Ask about this chapter, or ask for a change";
    const go = button("Send", "", chatAbout); go.append(el("small", "", "1 credit")); ask.append(box, go);
    const chatBox = el("div", "assistant-chat"); chatBox.append(log, ask);
    const page = el("div", "assistant-page active");
    const act = (title, about, run) => { const b = el("button", "assistant-action"); b.type = "button"; b.append(el("span", "", title), el("small", "", about)); b.addEventListener("click", run); page.append(b); };
    act("Edit this chapter", "Grammar, clarity and flow, start to finish", editAll);
    act("Check this chapter", "Finds names, places and facts that don’t match", check);
    menu.append(top, chatBox, page); document.body.append(menu); menu.style.display = "block";

    const line = (kind, text) => { const d = el("div", kind, text); log.append(d); log.hidden = false; log.scrollTop = d.offsetTop - log.offsetTop - 4; return d; };
    const work = (on) => { me.working = on; menu.querySelectorAll(".assistant-action,.chat-ask .btn,.change .btn:not([data-used])").forEach((b) => { b.disabled = on; }); undo.disabled = on || !me.undo.length; if (on) aiWorking = true; else aiWorking = false; };
    /** The chapter's words go with every question, and the end of the chapter before it. */
    const about = () => {
      const before = me.now.book.chapters.filter((c) => c.number < me.now.chapter.number && !c.turned_down).pop();
      return { storyId: null, title: me.now.book.title, genre: "Other", description: "", chapterTitle: "Chapter " + me.now.chapter.number + (me.now.title ? ": " + me.now.title : ""),
        plan: { ...(me.now.book.people?.length ? { "People in this book": me.now.book.people.join(", ") } : {}), ...(before ? { "How the chapter before this one ends": botReadable(before).body.slice(-2500) } : {}) }, manuscript: me.text };
    };
    async function put(text, undoing) {
      const was = me.text; work(true);
      let r = await save(me.now.book, me.now.chapter, text);
      for (const wait of [2000, 5000]) if (r.again) { await new Promise((go) => setTimeout(go, wait)); r = await save(me.now.book, me.now.chapter, text); }
      work(false);
      if (r.error) { if (undoing) me.undo.push(text); undo.disabled = !me.undo.length; showToast("Not saved. " + r.error); return false; }
      if (!undoing) me.undo.push(was);
      me.text = text.trim(); me.now.body = me.text; undo.disabled = !me.undo.length;
      showToast(undoing ? "Your last change is taken back." : "Changed and saved. Undo takes it back.");
      if (!me.now.book.saved) await window.loadBotApprovals?.(true);
      window.botPage?.refresh?.();
      return true;
    }
    function offer(c) {
      const card = line("change", ""), part = (name, text) => card.append(el("b", "", name), el("p", "", text));
      if (c.add) part("New text for the end of this chapter", c.add); else part("Now", c.was), part("Change it to", c.now || "(taken out)");
      if (!c.add && !findOnce(me.text, c.was)) { card.append(el("p", "", "These words are not in one place in the chapter, so ask again with a bit more detail.")); return; }
      const use = button(c.add ? "Add to this chapter" : "Use this change", "", async () => {
        const at = c.add ? null : findOnce(me.text, c.was);
        if (!c.add && !at) { showToast("Those words have changed since then, so nothing was replaced."); return; }
        if (await put(c.add ? me.text + "\n\n" + c.add : me.text.slice(0, at.start) + c.now + me.text.slice(at.end))) { use.disabled = true; use.dataset.used = "1"; use.textContent = "Changed"; }
      });
      card.append(use);
    }
    async function chatAbout() {
      const said = box.value.trim(); if (!said) { showToast("Type your question or what you want changed."); box.focus(); return; }
      if (!aiReady()) return;
      const before = me.talk.slice(-6).map((m) => (m.me ? "AUTHOR: " : "YOU: ") + m.text.slice(0, 700)).join("\n\n");
      const mine = line("mine", said), wait = line("theirs", "Thinking…"); box.value = ""; box.blur(); work(true);
      try {
        const text = await askAI({ about: about(), mode: "assist", action: "reply to the author", section: "Your chat reply", words: 700, content: before ? "The talk so far:\n\n" + before : "(The talk starts now.)", ask: CHAT_RULES + "\n\nTHE AUTHOR SAYS:\n" + said });
        const r = chatParts(text); me.talk.push({ me: true, text: said }, { text });
        if (r.say || !r.changes.length) wait.textContent = r.say || "I have nothing to add to that."; else wait.remove();
        r.changes.slice(0, 3).forEach(offer);
        if (r.cut) line("theirs", "One suggestion was too long and got cut off, so it is not shown. Ask for a smaller part.");
        log.scrollTop = mine.offsetTop - log.offsetTop - 4;
      } catch (e) { wait.remove(); mine.remove(); if (!log.children.length) log.hidden = true; if (!box.value) box.value = said; aiFailed(e, "The chapter is unchanged."); }
      finally { work(false); }
    }
    async function editAll() {
      if (!aiReady()) return;
      const parts = editParts(me.text), todo = parts.filter((p) => p.edit), n = todo.length; if (!n) { showToast("There are no words to edit."); return; }
      const cost = n + (n === 1 ? " credit" : " credits");
      if (!await askYes("Edit this chapter?", "The AI fixes grammar, clarity and flow in " + (n === 1 ? "one go" : n + " parts") + ". It keeps the plot, the names and the voice. Undo brings the old words back.", "Edit it · " + cost, "Not now")) return;
      const wait = line("theirs", "Editing…"); work(true); let done = 0, problem = null;
      try {
        for (const p of todo) {
          wait.textContent = "Editing part " + (done + 1) + " of " + n + "…"; const size = wordsIn(p.t);
          const r = tidyAiText(await askAI({ about: about(), mode: "assist", action: "improve", section: "Story passage", content: p.t, words: size > 230 ? 700 : 350, ask: "Edit this passage only. Fix grammar, spelling, clumsy sentences, repetition and weak rhythm. Keep every event, name, fact, line of dialogue and the author’s own voice. Keep the same paragraphs and about the same length. Do not add new plot." }));
          if (!r.bad && wordsIn(r.text) >= size * 0.6) { p.new = r.text; done++; }
        }
      } catch (e) { problem = e; }
      work(false);
      if (done && await put(parts.map((p) => p.new ?? p.t).join(""))) wait.textContent = done === n ? "The whole chapter is edited and saved." : done + " of " + n + " parts are edited and saved. The rest is as it was.";
      else wait.textContent = "The chapter is unchanged.";
      if (problem) aiFailed(problem, done ? "The rest of the chapter is unchanged." : "The chapter is unchanged.");
    }
    async function check() {
      if (!aiReady()) return;
      if (!await askYes("Check this chapter?", "The AI looks for clashes in names, places and timing. It changes nothing.", "Check it · 1 credit", "Not now")) return;
      const wait = line("theirs", "Checking…"); work(true);
      try {
        wait.textContent = await askAI({ about: about(), mode: "assist", action: "list problems only", section: "Continuity report", words: 350, content: "This section is a report, not story text. Replace everything here with a list of problems where the manuscript clashes with itself or with how the chapter before it ends: names, places, timeline, injuries, objects, and who knows what. One short line each, quoting the words that clash. If there are none, write: No problems found.", ask: "Report problems only. Do not write or rewrite any story text." });
      } catch (e) { wait.remove(); if (!log.children.length) log.hidden = true; aiFailed(e, "The chapter is unchanged."); }
      finally { work(false); }
    }
  }
  /** Leaving the screen puts the Assistant away. The talk is there when it opens again on the same chapter. */
  const goBefore = go; go = function (page, back) { goBefore(page, back); if (page !== "bots" && help) help.menu.style.display = "none"; };

  /* ---- The row of buttons under a chapter, and Approve all, in the plain reading list ---- */
  function bar(now) {
    const row = el("div", "toolbar bot-acts"), why = el("p", "small"); why.hidden = true;
    const add = (name, label, style, run) => { const ok = can(name, now), b = button(label, style, async () => { if (ok !== true) { why.textContent = ok; why.hidden = false; return; } b.disabled = true; try { await run(now); } finally { b.disabled = false; } }); if (ok !== true) b.setAttribute("aria-disabled", "true"); row.append(b); };
    add("play", "Read aloud", "", play);
    if (!owl()) add("approve", "Approve chapter " + now.chapter.number, "", approve);
    add("assistant", "Assistant", "secondary", assistant);
    if (!now.chapter.turned_down) add("turnDown", "Turn down", "ghost", turnDown);
    const box = el("div"); box.append(row, why); return box;
  }
  function allButton(book) {
    const list = allOf(book); if (owl() || list.length < 2) return null;
    return button("Approve all " + list.length + (open(book).length > list.length ? " (" + span(list) + ")" : " chapters"), "", () => approveAll(book));
  }

  window.botPageActions = { mark: textMark, play, approve, turnDown, assistant, save, approveAll, allOf, can };
  window.botChapterButtons = bar; window.botApproveAllButton = allButton;
})();
