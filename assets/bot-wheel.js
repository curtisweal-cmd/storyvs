/* Storyvs Bot Wheel
 * Lives on the Bot Writing screen, which only the owner has. The owner picks a bot and a story, writes an optional
 * direction, sets each writing bot's options, and starts a batch of 1, 3, 5 or 8 chapters.
 * The batch runs through the existing story-bot pipeline. Finished chapters wait for the owner's yes:
 * nothing is published until the owner publishes it.
 *
 * The wheel follows the book that is open on the page. Every list starts on "From the story", which sends nothing, so the
 * bots take it from the book itself. No circle holds more than 20 options: the owner asked for that on 26 December 2026.
 * Each book keeps its own choices.
 */
(function () {
  "use strict";

  // Each circle: lists of options. type "one" = one at a time, "many" = as many as you like. people: the open book's own people are offered too.
  const BOTS = [
    { id: "plot", icon: "open", name: "Plot", groups: [
      { key: "What happens", type: "one", options: ["Big fight", "Secret revealed", "Romance moment", "Rival appears", "Villain makes a move", "New quest", "Betrayal", "Rescue", "Chase or escape", "Plan goes wrong", "Quiet chapter to rest", "Win with a price"] },
      { key: "How the chapter ends", type: "one", options: ["Big cliffhanger", "Shock twist", "Danger ahead", "Secret half told", "Emotional moment", "Soft hook", "Calm ending", "Funny ending"] },
    ] },
    { id: "characters", icon: "user", name: "Characters", people: true, groups: [
      { key: "Who to follow", type: "one", options: ["The main pair", "The hero", "The heroine", "The rival", "The villain", "A mentor or friend", "Side characters", "The whole cast"] },
      { key: "Between them", type: "one", options: ["Closer together", "Sweet quiet moment", "Argument", "Misunderstanding", "Jealousy", "One saves the other", "Secret shared", "Working as a team", "Apart for a while", "Trust broken", "Making up", "First kiss"] },
    ] },
    { id: "dialogue", icon: "chat", name: "Dialogue", groups: [
      { key: "How they talk", type: "many", options: ["Funny", "Warm", "Romantic", "Serious", "Tense", "Angry", "Sad", "Teasing", "Mysterious", "Polite but cold", "Short and sharp", "Says less than they mean"] },
      { key: "How much talking", type: "one", options: ["Very little", "Some", "Balanced", "Plenty", "Mostly talking"] },
    ] },
    { id: "world", icon: "palette", name: "World", groups: [
      { key: "Where it happens", type: "one", options: ["Stay where we are", "A new room or building", "A new town", "A city", "A ruin or underground place", "A forest or wild land", "On the road", "By the sea", "A hidden place", "Back home"] },
      { key: "Show more of", type: "many", options: ["Daily life and food", "Weather and seasons", "History and legends", "Rulers and politics", "Money and trade", "Magic or special rules", "Creatures", "Sounds and smells"] },
    ] },
    { id: "narration", icon: "play", name: "Narration", groups: [
      { key: "Who tells it", type: "one", options: ["The hero, as I", "The heroine, as I", "The leads take turns, as I", "Close to the hero", "Close to the heroine", "Close, taking turns", "A storyteller"] },
      { key: "Speed", type: "one", options: ["Slow and detailed", "Steady", "Brisk", "Fast", "Starts slow, ends fast"] },
      { key: "Style", type: "one", options: ["Cosy", "Adventure", "Romantic", "Funny", "Mystery", "Dark (ages 13+)", "Epic", "Classic fantasy"] },
    ] },
    { id: "feelings", icon: "heart", name: "Feelings", groups: [
      { key: "What the reader should feel", type: "many", options: ["Hope", "Joy", "Love", "Longing", "Wonder", "Excitement", "Suspense", "Fear", "Dread", "Anger", "Grief", "Loneliness", "Guilt", "Pride", "Relief", "Curiosity", "Tenderness", "Courage", "Surprise", "Peace"] },
    ] },
    { id: "quality", icon: "star", name: "Quality", groups: [
      { key: "Checkers look harder at", type: "many", options: ["Facts match earlier chapters", "Names and people", "Time and dates", "Places", "Who knows which secret", "Injuries and healing", "Money and belongings", "No repeated lines", "No repeated scenes", "Natural talking", "Clear action", "Strong opening line", "Strong last line", "Show, don't tell", "Every scene matters", "Fewer clichés", "Hints for later", "Promises kept", "Spelling and grammar", "Easy to read"] },
    ] },
  ];

  const $ = (id) => document.getElementById(id);
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* storage blocked */ } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let bot = read("sv_wheel_bot", "dark-fantasy");

  // Choices are remembered for each book. A list with nothing picked is left to the story.
  const labelOf = (b, g) => b.name + " – " + g.key;
  const picksKey = () => "sv_wheel_picks_" + (story()?.story_id ?? "new_" + bot);
  function choicesNow() {
    const saved = read(picksKey(), {}) || {}, out = {};
    for (const b of BOTS) for (const g of b.groups) {
      const v = [].concat(saved[labelOf(b, g)] || []).filter((o) => typeof o === "string" && (g.options.includes(o) || (b.people && people().includes(o))));
      if (v.length) out[labelOf(b, g)] = g.type === "many" ? v : v.slice(0, 1);
    }
    return out;
  }
  const people = () => (story()?.people || []).filter((n) => typeof n === "string");
  /** What is sent to the bots: only what was really picked. */
  const flatChoices = () => Object.fromEntries(Object.entries(choicesNow()).map(([k, v]) => [k, v.join(", ")]));
  function pick(label, option) {
    const all = choicesNow(), g = BOTS.flatMap((b) => b.groups.map((x) => ({ ...x, label: labelOf(b, x) }))).find((x) => x.label === label), cur = all[label] || [];
    if (option === null) delete all[label];
    else if (cur.includes(option)) { all[label] = cur.filter((o) => o !== option); if (!all[label].length) delete all[label]; }
    else all[label] = g.type === "many" ? [...cur, option].slice(-6) : [option];
    write(picksKey(), all);
  }

  function build() {
    if ($("botWheelPanel") || !$("botWheelHost")) return;
    const panel = document.createElement("section");
    panel.id = "botWheelPanel"; panel.className = "bot-wheel-panel";
    panel.setAttribute("aria-label", "Bot Wheel");
    $("botWheelHost").append(panel);
    // The wheel itself is also at the top of the Bots page, in plain sight. A tap there opens the same choices.
    const top = document.createElement("section");
    top.id = "botWheelTop"; top.setAttribute("aria-label", "Bot Wheel");
    const pickBox = document.createElement("section");
    pickBox.id = "botPick"; pickBox.setAttribute("aria-label", "Pick a book to write"); pickShown = "";
    $("bpPage").before(pickBox, top);
    render(); renderPick();
  }

  /* Which story: the server says which ones a bot can add to, and which batches stopped part way. */
  let books = [], unfinished = [], server = "loading", asked = 0, canFinish = false;
  window.loadBotBooks = async function () {
    if (typeof isAdmin === "undefined" || !isAdmin) return;
    const turn = ++asked, r = await botCall({ action: "books" });
    if (turn !== asked) return;
    if (Array.isArray(r.data?.books)) { books = r.data.books; unfinished = r.data.unfinished || []; canFinish = r.data.can_finish === true; server = "ready"; }
    else server = r.status === 400 ? "old" : r.status === 401 ? "signin" : "down";
    keepDirection(); render(); renderPick();
    window.botPage?.library?.(server === "ready" ? books : null, unfinished);
    loadTeam();
  };
  window.renderBotWheel = () => { keepDirection(); render(); renderPick(); };
  const mineToWrite = () => books.filter((b) => !b.bot || b.bot === bot);
  function story() {
    const list = mineToWrite(), saved = read("sv_wheel_story_" + bot, null);
    if (saved === "new") return null;
    return list.find((b) => String(b.story_id) === String(saved)) || list.find((b) => b.bot === bot) || null;
  }
  // Called from a story's Options in the Library.
  let wanted = null;
  window.pickBotStory = (id) => { wanted = String(id); useWanted(); };
  // The wheel follows the book that is open on the page.
  window.wheelFollows = (id) => { if (String(story()?.story_id) === String(id)) return; keepDirection(); wanted = String(id); render(); renderPick(); };
  function useWanted() {
    const b = wanted && books.find((x) => String(x.story_id) === wanted);
    if (!b) return;
    wanted = null;
    if (b.bot && b.bot !== bot) { bot = b.bot; write("sv_wheel_bot", bot); }
    write("sv_wheel_story_" + bot, String(b.story_id));
  }
  function storyPicker() {
    if (server !== "ready") {
      const why = { loading: "Loading your stories…", old: "The bots on the server need their update before you can pick a story, so Write is off for now.", signin: "Your sign-in has run out. Log out and back in.", down: "Could not reach the bots. Check your signal, then tap Refresh." }[server];
      return `<p class="small" role="status">${why}</p>`;
    }
    const now = story(), list = mineToWrite();
    const option = (b) => `<option value="${Number(b.story_id)}"${now === b ? " selected" : ""}>${esc(b.title)} (${Number(b.words).toLocaleString()} words)</option>`;
    const group = (name, items) => items.length ? `<optgroup label="${name}">${items.map(option).join("")}</optgroup>` : "";
    return `<label for="botStory">Which story?</label>
      <select id="botStory" class="field"><option value="new"${now ? "" : " selected"}>Start a new book</option>${group("This bot's books", list.filter((b) => b.bot))}${group("Your other stories", list.filter((b) => !b.bot))}</select>
      ${now && !now.bot ? '<p class="small">Only one bot can add to a story, so this one will belong to the bot you picked.</p>' : ""}`;
  }

  /* How much to write. A new book also gets a genre and a reading age; a story already begun keeps its own. */
  const SIZES = [1, 3, 5, 8], LENGTHS = [3000, 3500, 4000], AGES = ["Young Adult", "Adult", "Middle Grade"], LEADS = [["glm", "Boss Bear"], ["deepseek", "The Owl"]];
  const plural = (n) => n + (n === 1 ? " chapter" : " chapters");
  // Curt set at least 3,000 words a chapter on 27 December 2026: the bots aim for 3,500 and stop at 4,000. A shorter length picked before that does not stay.
  function plan() {
    const saved = read("sv_wheel_plan_" + bot, {}) || {}, has = (list, v, d) => (list.includes(v) ? v : d);
    return { chapters: has(SIZES, saved.chapters, 8), words: has(LENGTHS, saved.length, window.botRules?.words || 3500), genre: has(genres(), saved.genre, ""), audience: has(AGES, saved.audience, AGES[0]), lead: has(LEADS.map(([id]) => id), saved.lead, "glm") };
  }
  const setPlan = (change) => write("sv_wheel_plan_" + bot, { ...(read("sv_wheel_plan_" + bot, {}) || {}), ...change });
  const genres = () => [...($("storyGenre")?.options || [])].map((o) => o.value).filter((g) => g && g !== "Other");
  function planPicker(now) {
    const p = plan(), pick = (id, label, items, cur) => `<div><label for="${id}">${label}</label><select id="${id}" class="field">${items.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></div>`;
    return `${bot === "free-team" ? '<p class="small">The free bots take turns writing, and the two paid bots check every chapter.</p>' : `<div class="bw-gkey" id="bwLeadName">Who writes it?</div>
      <div class="bw-seg" role="radiogroup" aria-labelledby="bwLeadName">${LEADS.map(([id, n]) => `<button type="button" role="radio" aria-checked="${p.lead === id}" class="${p.lead === id ? "on" : ""}" data-lead="${id}">${n}</button>`).join("")}</div>`}
      <div class="bw-gkey" id="bwSizeName">How many chapters?</div>
      <div class="bw-seg bw-four" role="radiogroup" aria-labelledby="bwSizeName">${SIZES.map((n) => `<button type="button" role="radio" aria-checked="${p.chapters === n}" class="${p.chapters === n ? "on" : ""}" data-size="${n}">${n}</button>`).join("")}</div>
      <div class="bw-two">${pick("bwWords", "Chapter length", LENGTHS.map((n) => [n, "About " + n.toLocaleString() + " words"]), p.words)}
      ${now ? "" : pick("bwGenre", "Genre", [["", "This bot's usual"], ...genres().map((g) => [g, g])], p.genre) + pick("bwAge", "Written for", AGES.map((a) => [a, a]), p.audience)}</div>`;
  }
  const at = (iso) => new Date(iso).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
  function stoppedCard(u) {
    const total = u.chapters || 3, why = u.moved || (u.working ? "It is writing now." : u.reason || "It stopped part way.");
    const next = u.moved ? "You can only set it aside. A copy of its chapters is kept."
      : u.working ? "" : u.resume_at ? "The bot carries on by itself after " + at(u.resume_at) + "." : "Tap Carry on and it starts from where it got to.";
    return `<div class="bw-summary"><b>${nameOf(u.bot)}: ${esc(u.title)}</b><p class="small">${u.chapters_written} of ${plural(total)} done. ${esc(why)} ${next}</p><div class="toolbar">${u.moved ? "" : `<button type="button" class="btn secondary" data-carry="${esc(u.run_id)}" data-carry-bot="${esc(u.bot)}">${u.working ? "Watch it" : "Carry on"}</button>`}${u.working ? "" : `<button type="button" class="btn ghost" data-aside="${esc(u.run_id)}" data-carry-bot="${esc(u.bot)}">Set aside</button>`}</div></div>`;
  }
  async function setAside(id, run) {
    if (!await askYes("Set this batch aside?", "It stops for good and its chapters are not added to your story. A copy of them is kept.", "Yes, set it aside")) return;
    const r = await botCall({ action: "set_aside", bot: id, run_id: run });
    if (!r.data) { showToast(r.msg || "Could not reach the bots. Try again in a minute."); return; }
    try { if (JSON.parse(localStorage.getItem("sv_bot_run_" + id))?.id === run) localStorage.removeItem("sv_bot_run_" + id); } catch (_) { /* nothing saved */ }
    showToast("Set aside."); window.loadBotBooks();
  }
  const leftOver = () => typeof botRunning !== "undefined" && botRunning ? [] : unfinished;
  const WHO = [["dark-fantasy", "Writing Bot 1"], ["romance", "Writing Bot 2"], ["free-team", "Free bots"]];
  const nameOf = (id) => (WHO.find(([x]) => x === id) || WHO[0])[1];

  function summaryLines() {
    return Object.entries(flatChoices()).map(([k, v]) => k + ": " + v);
  }

  let asking = false; // The "Ready to write" box is open. It stays open when the page refreshes itself.
  function render() {
    const panel = $("botWheelPanel");
    if (!panel) return;
    const direction = read("sv_wheel_direction_" + bot, "");
    useWanted();
    const now = story(), left = leftOver().find((u) => u.bot === bot);
    const p = plan(), size = p.chapters;
    const running = typeof botRunning !== "undefined" && botRunning;
    const picked = choicesNow(), many = Object.values(picked).flat().length;
    const ring = BOTS.map((b, i) => {
      const angle = (i / BOTS.length) * 2 * Math.PI - Math.PI / 2, x = Math.round(Math.cos(angle) * 112), y = Math.round(Math.sin(angle) * 112);
      const n = b.groups.reduce((sum, g) => sum + (picked[labelOf(b, g)] || []).length, 0);
      return `<button type="button" class="bw-node${n ? " on" : ""}" style="transform:translate(${x}px,${y}px)" data-box="${b.id}" aria-label="${esc(b.name)}, ${n ? n + " picked" : "from the story"}"><b>${ico(b.icon)}</b><span>${esc(b.name)}</span>${n ? `<i>${n}</i>` : ""}</button>`;
    }).join("");
    const wheel = `<div class="bw-wheel" aria-label="Bot Wheel choices">${ring}
        <button type="button" class="bw-center" ${running || server !== "ready" ? "disabled" : ""} data-go="summary"><b>Write</b><span>${plural(size)}</span></button>
      </div>
      <p class="bw-picks">${many ? Object.values(picked).flat().map((o) => `<span>${esc(o)}</span>`).join("") : "Nothing picked, so the bots follow the story."}</p>
      <div class="bw-quick"><button type="button" data-quick="surprise">Surprise me</button><button type="button" data-quick="clear"${many ? "" : " disabled"}>Clear choices</button></div>`;
    const about = server !== "ready" ? "Loading your story…" : !now ? "A new book" : `<b>${esc(now.title)}</b> · ${now.ended ? "this book is finished" : now.chapters ? "next is chapter " + (Number(now.chapters) + 1) : "the bots carry on from here"}`;
    if ($("botWheelTop")) $("botWheelTop").innerHTML = `<h3>Bot Wheel</h3><p class="bw-about">${about}</p>` + wheel;
    drawOptions();

    panel.innerHTML = `
      ${leftOver().map(stoppedCard).join("")}
      <div class="bw-seg bw-three" role="radiogroup" aria-label="Which bot">
        ${WHO.map(([id, n]) => `<button type="button" role="radio" aria-checked="${bot === id}" class="${bot === id ? "on" : ""}" data-bot="${id}">${n}</button>`).join("")}
      </div>
      ${storyPicker()}
      ${planPicker(now)}
      <label for="botWheelDirection">Your direction <span class="small">(optional)</span></label>
      <textarea id="botWheelDirection" class="field" rows="3" maxlength="3000" placeholder="What should happen? e.g. Demi finds out Curtis is secretly rich. Leave empty and the bots follow your story and what you picked on the wheel.">${esc(direction)}</textarea>
      <p class="small bw-note">What you write here steers the chapters and comes first. If it is empty, the bots follow your story and the wheel.</p>
      ${wheel}
      ${asking && !running && server === "ready" ? `<div class="bw-summary" id="bwReady"><h4>Ready to write</h4>
        <p class="small"><b>Bot:</b> ${nameOf(bot)} · ${plural(size)} of about ${p.words.toLocaleString()} words. A different bot checks each one. ${after()}</p>
        <p class="small"><b>Story:</b> ${now ? esc(now.title) + ", next " + plural(size) : "A new book" + (p.genre ? ", " + esc(p.genre) : "") + ", " + esc(p.audience)}</p>
        ${left ? `<p class="small"><b>Heads up:</b> this bot has an unfinished batch for ${esc(left.title)}, ${left.chapters_written} of ${plural(left.chapters || 3)} done. Starting this one leaves those chapters behind.${left.moved ? "" : ` To keep them, tap Back, then ${left.working ? "Watch it" : "Carry on"}.`}</p>` : ""}
        <p class="small"><b>Writer:</b> ${bot === "free-team" ? "The free bots, taking turns. The two paid bots check." : `${LEADS.find(([id]) => id === p.lead)[1]}. The other one checks and steps in if needed.`} Never more than $${dayCap()} a day and $${cap()} a month.</p>
        <p class="small"><b>Your direction:</b> ${direction.trim() ? esc(direction.trim()) : "None. The story and the wheel guide the bots."}</p>
        ${many ? `<details><summary class="small">What you picked on the wheel</summary><ul class="small">${summaryLines().map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>` : ""}
        <div class="toolbar"><button type="button" class="btn" data-go="start">${left ? "Leave it and start this" : "Start writing"}</button><button type="button" class="btn secondary" data-go="back">Back</button></div></div>` : ""}
      <p class="small bw-note">${window.botOwl ? "The Owl checks what the bots write before it goes into your book." : "The bots stop when these are done and wait for your yes."} Nothing is published. All bots follow the same 20 core writing rules.</p>`;
  }

  /* One circle's options, in a sheet of their own with big buttons. A tap picks, a second tap takes it back, Done closes. */
  let openBox = null;
  function options(id) {
    $("bwSheet")?.remove(); openBox = id; // Two quick taps must not stack two sheets.
    const back = document.createElement("div"); back.className = "story-menu-backdrop"; back.id = "bwSheet";
    back.innerHTML = '<div class="story-menu bw-sheet" role="dialog" aria-modal="true"></div>';
    back.addEventListener("click", (e) => {
      const t = e.target.closest("button");
      if (e.target === back || t?.dataset.done !== undefined) return shut();
      if (!t) return;
      if (t.dataset.box) openBox = t.dataset.box; else pick(t.dataset.label, t.dataset.opt ?? null);
      keepDirection(); render();
      if (t.dataset.box) back.firstElementChild.scrollTop = 0;
    });
    back.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
    document.body.append(back); drawOptions(); back.querySelector("[data-done]").focus({ preventScroll: true });
  }
  function shut() { const from = openBox; openBox = null; $("bwSheet")?.remove(); $("botWheelTop")?.querySelector(`[data-box="${from}"]`)?.focus({ preventScroll: true }); }
  function drawOptions() {
    const host = $("bwSheet")?.firstElementChild, box = BOTS.find((b) => b.id === openBox); if (!host || !box) return;
    const picked = choicesNow(), now = story(), at = BOTS.indexOf(box), near = (n) => BOTS[(at + n + BOTS.length) % BOTS.length];
    host.setAttribute("aria-label", box.name);
    const chip = (label, o, on, text) => `<button type="button" class="bw-chip${on ? " on" : ""}" aria-pressed="${on}" data-label="${esc(label)}"${o === null ? "" : ` data-opt="${esc(o)}"`}>${esc(text || o)}</button>`;
    const list = (label, items, cur, first) => `<div class="bw-chips">${first ? chip(label, null, !cur.length, "From the story") : ""}${items.map((o) => chip(label, o, cur.includes(o))).join("")}</div>`;
    const active = document.activeElement?.closest?.("#bwSheet button")?.dataset, place = host.scrollTop;
    host.innerHTML = `<div class="bw-sh"><h3>${esc(box.name)}</h3><button type="button" class="bw-done" data-done>Done</button></div>
      <p>${now ? esc(now.title) : "A new book"}</p>
      ${box.groups.map((g, i) => {
        const label = labelOf(box, g), cur = picked[label] || [], own = box.people && !i ? people() : [];
        return `<div class="bw-group"><div class="bw-gkey">${esc(g.key)}${g.type === "many" ? " <span>(pick up to 6)</span>" : ""}</div>${list(label, g.options, cur, true)}${own.length ? `<div class="bw-gkey">People in this story</div>${list(label, own, cur, false)}` : ""}</div>`;
      }).join("")}
      <div class="bw-turn"><button type="button" data-box="${near(-1).id}">‹ ${esc(near(-1).name)}</button><button type="button" data-box="${near(1).id}">${esc(near(1).name)} ›</button></div>`;
    host.scrollTop = place;
    if (active) [...host.querySelectorAll("button")].find((b) => b.dataset.label === active.label && b.dataset.opt === active.opt && b.dataset.box === active.box)?.focus({ preventScroll: true });
  }
  /** One option in three or four of the circles. Who tells the story is never changed by chance. */
  function surprise() {
    const all = {}, from = BOTS.filter((b) => !["narration", "quality"].includes(b.id)).sort(() => Math.random() - 0.5).slice(0, 4);
    for (const b of from) { const g = b.groups[0]; all[labelOf(b, g)] = [g.options[Math.floor(Math.random() * g.options.length)]]; }
    write(picksKey(), all);
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("#botWheelTop button, #botWheelPanel :is([data-box],[data-quick])");
    if (!t) return;
    keepDirection();
    if (t.dataset.box) return options(t.dataset.box);
    if (t.dataset.quick) { if (t.dataset.quick === "surprise") surprise(); else write(picksKey(), {}); return render(); }
    asking = true; render(); window.botPage.tools("botRunBox"); $("bwReady")?.scrollIntoView({ block: "start" });
  });
  document.addEventListener("click", (e) => {
    const panel = $("botWheelPanel");
    if (!panel || !panel.contains(e.target)) return;
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.carry) { carryOnBot(t.dataset.carryBot, t.dataset.carry); return; }
    if (t.dataset.aside) { setAside(t.dataset.carryBot, t.dataset.aside); return; }
    if (t.dataset.size) { keepDirection(); setPlan({ chapters: Number(t.dataset.size) }); return render(); }
    if (t.dataset.lead) { keepDirection(); setPlan({ lead: t.dataset.lead }); return render(); }
    if (t.dataset.bot) { keepDirection(); bot = t.dataset.bot; write("sv_wheel_bot", bot); render(); return renderPick(); }
    if (t.dataset.go === "summary") { keepDirection(); asking = true; render(); return $("bwReady")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    if (t.dataset.go === "back") { keepDirection(); asking = false; return render(); }
    if (t.dataset.go === "start") return start();
  });
  document.addEventListener("change", (e) => {
    const field = { bwWords: "length", bwGenre: "genre", bwAge: "audience" }[e.target?.id];
    if (field) { keepDirection(); setPlan({ [field]: field === "length" ? Number(e.target.value) : e.target.value }); render(); }
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "botStory") { keepDirection(); write("sv_wheel_story_" + bot, e.target.value); render(); renderPick(); } });
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "botWheelDirection") keepDirection(); });

  function keepDirection() {
    const box = $("botWheelDirection");
    if (box) write("sv_wheel_direction_" + bot, box.value.slice(0, 3000));
  }

  async function start() {
    keepDirection(); asking = false;
    if (typeof runBotBatch !== "function") return;
    if (!sb) { showToast("The bots could not be reached. Your choices are saved."); return; }
    const flat = flatChoices();
    const wheel = { direction: read("sv_wheel_direction_" + bot, "").trim(), choices: flat };
    const now = story(), left = leftOver().find((u) => u.bot === bot);
    const started = runBotBatch(bot, wheel, { ...plan(), ...(now ? { story_id: now.story_id } : { new_book: true }) }, left?.run_id);
    // The direction was for this batch; options stay selected for next time.
    write("sv_wheel_direction_" + bot, "");
    const box = $("botWheelDirection"); if (box) box.value = "";
    render();
    await started;
  }

  /* Pick a book: the owner chooses a book with no ending yet, and has its bot write it to the end or 8 more chapters.
     It is the same choice of book as the wheel's, so the page, the wheel and this box always show one book. */
  const LONG_ENOUGH = 12, AT_A_TIME = 8; // The bots plan a book of about 12 chapters, and stop for a yes after 8.
  const toTheEnd = (b) => Math.min(AT_A_TIME, Math.max(3, LONG_ENOUGH - (Number(b.chapters) || 1)));
  const botFor = (b) => b.bot || (/romance/i.test(b.genre) ? "romance" : "dark-fantasy");
  const sameBot = (id, other) => String(other || "").replace(/_/g, "-").replace(/^contemporary-/, "") === id;
  const theBot = (id, does, do_) => id === "free-team" ? "The free bots " + do_ : `${nameOf(id)} ${does}`;
  const after = () => (window.botOwl ? "The Owl then checks them and adds the good ones to your book." : "The chapters then wait for your yes.");
  const left = (x) => x.chapters.filter((c) => !c.turned_down).length;
  /** Why this book can't be written on now: { say, open } with the book to open for it, or null. */
  function inTheWay(b) {
    const id = botFor(b), lists = window.botBooksToRead?.() || [], going = unfinished.find((u) => u.bot === id && u.working);
    if (typeof botRunning !== "undefined" && botRunning) return { say: "A bot is writing now. Let it finish, or pause it first.", watch: true };
    // Chapters that wait for a yes or no would clash with new ones, because both follow the same last page.
    const own = lists.find((x) => x.story_id === b.story_id && (x.running || (x.unfinished !== false && left(x))));
    if (own?.running) return { say: "The bots are writing on this book now.", watch: true };
    if (window.botOwl && own) {
      if (own.unfinished === undefined) return { say: `The Owl is checking the ${plural(left(own))} the bots just wrote for this book.`, open: own };
      const u = unfinished.find((x) => x.bot === id && x.title === b.title && !x.moved);
      if (u) return { say: `The bots stopped after ${u.chapters_written} of ${plural(u.chapters || 3)}.`, carry: u };
    } else if (own) return { say: `First approve or turn down the ${plural(left(own))} waiting in this book.`, open: own };
    if (going) return { say: `${theBot(id, "is", "are")} writing ${going.title} now.`, watch: true };
    // The server starts nothing new for a bot whose finished batch waits for the owner, whichever book it is for.
    const held = lists.find((x) => sameBot(id, x.bot) && x.unfinished === undefined && left(x));
    return held ? { say: window.botOwl ? `The Owl is checking ${held.title} first. ${theBot(id, "is", "are")} free again after that.` : `${theBot(id, "waits", "wait")} for your yes or no on ${held.title} first.`, open: held } : null;
  }
  /** True when the story these chapters belong to is no longer a private story here, so they have nowhere to go. */
  window.botStoryGone = (id) => server === "ready" && !!id && !books.some((b) => b.story_id === Number(id));
  let pickShown = "";
  function renderPick() {
    const host = $("botPick"); if (!host) return;
    const list = books.filter((b) => !b.ended), now = story(), b = list.includes(now) ? now : null, toEnd = read("sv_bot_pick_end", true) !== false;
    const more = (x) => {
      const n = toEnd ? toTheEnd(x) : AT_A_TIME, block = inTheWay(x);
      if (block) return `<p class="small" role="status">${esc(block.say)}</p>${block.open ? `<button type="button" class="btn" data-pick-open="${esc(block.open.id)}">Read ${window.botOwl ? "them" : "the waiting chapters"}</button>` : block.carry ? '<button type="button" class="btn" data-pick-carry>Carry on writing</button>' : '<button type="button" class="btn secondary" data-pick-watch>See how far it is</button>'}`;
      return `<div class="bw-seg" role="radiogroup" aria-label="How much to write">${[[true, "To the end"], [false, AT_A_TIME + " chapters"]].map(([v, name]) => `<button type="button" role="radio" aria-checked="${toEnd === v}" class="${toEnd === v ? "on" : ""}" data-pick-end="${v}">${name}</button>`).join("")}</div>
        <p class="small" role="status">${theBot(botFor(x), "writes", "write")} ${plural(n)}${toEnd ? ", and the last one ends the book" : ""}. ${after()} Nothing is published.</p>
        <button type="button" class="btn" data-pick-start>Start writing</button>`;
    };
    const row = (x) => {
      const wait = (window.botBooksToRead?.() || []).find((r) => r.story_id === x.story_id && (r.running || (r.unfinished !== false && left(r))));
      const state = wait ? (wait.running ? "being written" : plural(left(wait)) + (window.botOwl ? (wait.unfinished ? " started" : " with the Owl") : (left(wait) === 1 ? " waits" : " wait") + " for you")) : "not finished";
      return `<div class="bp-row${x === b ? " on" : ""}"><button type="button" class="bp-name" aria-pressed="${x === b}" data-pick-book="${Number(x.story_id)}"><b>${esc(x.title)}</b><span>${x.chapters ? plural(Number(x.chapters)) : Number(x.words).toLocaleString() + " words"} · ${state}</span></button>${x === b ? more(x) : ""}</div>`;
    };
    const bots = list.filter((x) => x.bot), own = list.filter((x) => !x.bot);
    const why = { loading: "Loading your books…", signin: "Your sign-in has run out. Log out and back in.", old: "The bots on the server need their update first.", down: "Could not reach the bots. Check your signal." }[server];
    const html = `<h3>Pick a book to write</h3>${server !== "ready" ? `<p class="small" role="status">${why}</p>${server === "loading" ? "" : '<button type="button" class="btn secondary" data-pick-again>Try again</button>'}`
      : list.length ? `<p class="small">Tap a book.</p>${bots.map(row).join("")}${own.length ? `<details${own.includes(b) || host.querySelector("details")?.open ? " open" : ""}><summary>Your other stories (${own.length})</summary>${own.map(row).join("")}</details>` : ""}` : '<p class="small">Every book here has an ending.</p>'}`;
    host.hidden = false;
    // Built again only when something changed, so the page does not jump under your finger.
    if (html === pickShown && host.childElementCount) return;
    const had = document.activeElement?.closest?.("#botPick button")?.dataset;
    pickShown = html; host.innerHTML = html;
    if (had) [...host.querySelectorAll("button")].find((x) => x.dataset.pickBook === had.pickBook && x.dataset.pickEnd === had.pickEnd)?.focus({ preventScroll: true });
  }
  window.renderBotPick = renderPick;
  /** Boss Bear was asked to write in a bot's book: the Bear leads, what was said is the direction, and the list of books opens. */
  window.bearWritesBook = (said) => {
    keepDirection(); setPlan({ lead: "glm" });
    if (said) { write("sv_wheel_direction_" + bot, said); if ($("botWheelDirection")) $("botWheelDirection").value = said; }
    render(); renderPick(); window.botPage?.tools("bpDrawer"); $("botPick")?.scrollIntoView({ block: "start" });
  };
  async function writeBook() {
    const b = story(), toEnd = read("sv_bot_pick_end", true) !== false;
    if (!b || b.ended) return;
    const block = inTheWay(b); if (block) { renderPick(); showToast(block.say); return; }
    keepDirection();
    if (bot !== botFor(b)) { bot = botFor(b); write("sv_wheel_bot", bot); }
    write("sv_wheel_story_" + bot, String(b.story_id)); render();
    const n = toEnd ? toTheEnd(b) : AT_A_TIME, p = plan(), stopped = leftOver().find((u) => u.bot === bot), direction = read("sv_wheel_direction_" + bot, "").trim();
    const yes = await askYes((toEnd ? "Finish " : "Write more of ") + b.title + "?",
      `${bot === "free-team" ? "The free bots write" : LEADS.find(([x]) => x === p.lead)[1] + " writes"} ${plural(n)}${toEnd ? ", and the last one ends the story" : ""}. ${after()} Nothing is published. It stays inside $${dayCap()} a day, so it may take a few days.`
      + (direction ? ` Your direction goes with it: “${direction.length > 160 ? direction.slice(0, 160) + "…" : direction}”` : "")
      + (stopped ? ` This bot also has a stopped batch for ${stopped.title}. That one stays here to read, but the bot stops working on it.` : ""), "Yes, write it", "Not yet");
    if (!yes) return;
    asking = false;
    const started = runBotBatch(bot, { direction, choices: flatChoices() }, { ...p, chapters: n, story_id: b.story_id, finish: toEnd }, stopped?.run_id);
    // The direction was for this batch, as with the wheel's own button.
    write("sv_wheel_direction_" + bot, ""); if ($("botWheelDirection")) $("botWheelDirection").value = "";
    render(); renderPick(); window.botPage.tools("botRunBox");
    await started;
  }
  function pickBook(id) {
    const b = books.find((x) => x.story_id === id); if (!b) return;
    // A bot's book also opens on the page. While a chapter is being edited nothing changes.
    if (window.botPage?.editing) { showToast("Tap Done first, then try again."); return; }
    if (b.bot) window.botPage?.open("s" + b.story_id);
    keepDirection(); wanted = String(b.story_id); render(); renderPick();
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("#botPick button"); if (!t) return;
    if (t.dataset.pickEnd) { write("sv_bot_pick_end", t.dataset.pickEnd === "true"); return renderPick(); }
    if (t.dataset.pickBook) return pickBook(Number(t.dataset.pickBook));
    if (t.dataset.pickOpen) return window.botPage.openWaiting(t.dataset.pickOpen);
    if (t.dataset.pickAgain !== undefined) { server = "loading"; renderPick(); return window.loadBotBooks(); }
    if (t.dataset.pickCarry !== undefined) { const u = story() && inTheWay(story())?.carry; if (u) { window.botPage.tools("botRunBox"); carryOnBot(u.bot, u.run_id); } return; }
    if (t.dataset.pickWatch !== undefined) return window.botPage.tools("botRunBox");
    if (t.dataset.pickStart !== undefined) writeBook();
  });

  /* The writing bots: who is writing, trying one out, dropping one, and what the checkers said in the last 30 days. */
  // The box with the try-out buttons is off the page. Curt asked for that on 25 December 2026. Say true here to bring it back.
  const SHOW_TEAM = false;
  let crew = null, tried = {}, busyBot = "";
  const cap = () => Math.round((crew?.cap_cents ?? 3000) / 100);
  const dayCap = () => (Number(crew?.day_cap_cents || 250) / 100).toFixed(2);
  const KEYS = { cloudflare: "Needs the two Cloudflare keys", groq: "Needs the Groq key" };
  const KINDS = { plan: "Plan", chapter: "Chapter", continuity: "Fit between chapters", "creative-director": "Final read" };
  async function loadTeam() {
    const r = await botCall({ action: "bots" });
    if (Array.isArray(r.data?.writers)) { crew = r.data; renderTeam(); }
  }
  // Findings come back in several shapes. Show the sentences in them, whatever the shape.
  function sentences(value, out = []) {
    if (typeof value === "string") { if (value.trim().length > 3) out.push(value.trim()); }
    else if (Array.isArray(value)) value.forEach((v) => sentences(v, out));
    else if (value && typeof value === "object") Object.values(value).forEach((v) => sentences(v, out));
    return out;
  }
  function writerRow(w) {
    const say = tried[w.id], can = crew.records_ready;
    const state = w.dropped ? "Dropped" : !w.has_key ? KEYS[w.service] || "Needs a key" : w.on_team ? "Ready" : "Reserve, steps in if you drop one";
    return `<li class="bw-writer"><div class="bw-wrow"><div><b>${esc(w.name)}</b><span class="small">${esc(state)}</span></div>
      <div class="bw-wbtns">${w.has_key && !w.dropped ? `<button type="button" class="btn ghost" data-try="${esc(w.id)}" aria-label="Try ${esc(w.name)}"${busyBot ? " disabled" : ""}>${busyBot === w.id ? "Writing…" : "Try"}</button>` : ""}${can ? `<button type="button" class="btn ghost" data-${w.dropped ? "keep" : "drop"}="${esc(w.id)}" aria-label="${w.dropped ? "Bring back" : "Drop"} ${esc(w.name)}">${w.dropped ? "Bring back" : "Drop"}</button>` : ""}</div></div>
      ${say ? `<p class="small" role="status">${esc(say)}</p>` : ""}</li>`;
  }
  function checkRow(c) {
    const lines = sentences(c.findings).slice(0, 12), name = (KINDS[c.kind] || c.kind) + (c.kind === "chapter" && c.chapter ? " " + c.chapter : "");
    return `<details class="bw-check"><summary><b>${esc(name)}</b> · ${esc(c.story_title || "New book")} · ${Number(c.score || 0)} of 100<span class="small">${esc(at(c.created_at))}. Written by ${esc(c.writer)}, checked by ${esc(c.checker)}.</span></summary>
      ${lines.length ? `<ul class="small">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : '<p class="small">Nothing to fix.</p>'}
      <button type="button" class="btn ghost" data-delcheck="${Number(c.id)}">Delete this record</button></details>`;
  }
  function renderTeam() {
    const host = $("botTeamBox");
    if ($("botTeamFold")) $("botTeamFold").hidden = !SHOW_TEAM;
    if (!host || !crew || !SHOW_TEAM) return;
    const open = [...host.querySelectorAll("details[id][open]")].map((d) => d.id), ready = crew.writers.filter((w) => w.on_team && w.has_key).length;
    const money = "$" + (Number(crew.spent_cents || 0) / 100).toFixed(2);
    host.innerHTML = `<p class="small">${ready} of ${crew.writers.filter((w) => w.on_team).length} are ready. They are free, and their services do not train on your writing. A different bot checks each chapter. Paid AI on Cloudflare: ${money} of $${cap()} used this month.</p>
      ${crew.records_ready ? "" : '<p class="small">Dropping a bot and keeping check records start after the database update.</p>'}
      <details id="bwCrew"><summary>See the bots</summary><ul class="bw-crew">${crew.writers.map(writerRow).join("")}</ul></details>
      ${crew.records_ready ? `<details id="bwChecks"><summary>What the checkers said (${crew.checks.length})</summary><p class="small">Kept for 30 days, then deleted by itself.</p>${crew.checks.length ? crew.checks.map(checkRow).join("") : '<p class="small">Nothing yet.</p>'}</details>` : ""}`;
    host.hidden = false;
    open.forEach((id) => { if ($(id)) $(id).open = true; });
  }
  document.addEventListener("click", async (e) => {
    const t = e.target.closest?.("#botTeamBox button");
    if (!t) return;
    const { try: tryId, drop, keep, delcheck } = t.dataset, failed = "Could not reach the bots. Try again in a minute.";
    if (tryId) {
      if (busyBot) return;
      busyBot = tryId; delete tried[tryId]; renderTeam();
      const r = await botCall({ action: "try_bot", id: tryId });
      busyBot = ""; tried[tryId] = r.data?.ok ? r.data.text : r.data?.reason || r.msg || failed; return renderTeam();
    }
    if (drop || keep) {
      const name = crew.writers.find((w) => w.id === (drop || keep))?.name;
      if (drop && !await askYes("Drop " + name + "?", "It stops writing and checking, and the next reserve steps in. You can bring it back any time.", "Yes, drop it")) return;
      const r = await botCall({ action: drop ? "drop_bot" : "keep_bot", id: drop || keep });
      if (r.data?.writers) crew = r.data; else showToast(r.msg || failed);
      return renderTeam();
    }
    if (delcheck) {
      const r = await botCall({ action: "delete_check", id: Number(delcheck) });
      if (!r.data) return showToast(r.msg || failed);
      crew.checks = crew.checks.filter((c) => c.id !== Number(delcheck)); renderTeam();
    }
  });

  function sync() {
    const admin = typeof isAdmin !== "undefined" && isAdmin === true;
    if (admin) build(); else { $("botWheelPanel")?.remove(); $("botWheelTop")?.remove(); $("botPick")?.remove(); crew = null; if ($("botTeamBox")) { $("botTeamBox").hidden = true; $("botTeamBox").replaceChildren(); } }
    if ($("rowBots")) $("rowBots").hidden = !admin;
    $("navBots").hidden = !admin;
    if (!admin && $("bots").classList.contains("active")) go("settings");
  }
  if (typeof checkAdmin === "function") {
    const original = checkAdmin;
    window.checkAdmin = async function () { const r = await original.apply(this, arguments); sync(); return r; };
  }
  document.addEventListener("visibilitychange", sync);
  setTimeout(sync, 0); setTimeout(sync, 2500);
})();
