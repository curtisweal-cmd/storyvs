/* Storyvs Bot Wheel
 * Lives on the Bot Writing screen, which only the owner has. The owner picks a bot and a story, writes an optional
 * direction, sets each writing bot's options, and starts a batch of 1, 3, 5 or 10 chapters.
 * The batch runs through the existing story-bot pipeline and always waits in
 * Approvals: nothing is published until the owner approves it.
 *
 * Every option list always has one choice selected, so the bots are always guided.
 * The direction box is optional: when it is empty the selected options guide the bots.
 */
(function () {
  "use strict";

  // Each bot box: groups of options. type "one" = exactly one selected, "many" = at least one.
  // hidden: not shown and not sent, so the bots judge it from the story. Delete the word to bring a list back:
  // whatever was picked in it before is still saved.
  const ALL_BOTS = [
    { id: "plot", icon: "open", name: "Plot", groups: [
      { key: "What happens", type: "one", options: ["Keep going naturally", "Big fight", "Secret revealed", "Romance moment", "Rival appears", "Villain makes a move", "New quest", "Training or levelling up", "Betrayal", "Rest and recovery chapter"] },
      { key: "Pace", type: "one", def: 3, options: ["Very slow and detailed", "Slow", "Steady", "Balanced", "Brisk", "Fast", "Very fast and punchy", "Builds slow, ends fast"] },
      { key: "Chapter endings", type: "one", options: ["Big cliffhanger", "Shock twist", "Danger ahead", "Secret half-revealed", "Emotional moment", "Soft hook", "Calm ending", "Funny ending"] },
    ] },
    { id: "characters", icon: "user", name: "Characters", groups: [
      { key: "Focus on", type: "one", options: ["The main pair", "The hero", "The heroine", "The rival", "The villain", "A mentor or friend", "Side characters", "The whole cast"] },
      { key: "Growth this batch", hidden: true, type: "one", options: ["Level up", "New skill", "New class or title", "Learns a lesson", "Faces a fear", "Loses something", "Earns respect", "Gets hurt and has to recover", "No change"] },
      { key: "Relationship moment", type: "one", options: ["Closer together", "Sweet quiet moment", "Argument", "Misunderstanding", "Jealousy", "Rescue", "Secret shared", "Working as a team", "Apart for a while", "None"] },
    ] },
    { id: "dialogue", icon: "chat", name: "Dialogue", groups: [
      { key: "Amount of talking", hidden: true, type: "one", def: 3, options: ["Very little", "Light", "Some", "Balanced", "Plenty", "Lots", "Mostly dialogue", "Varies by scene"] },
      { key: "Tone", type: "one", def: 9, options: ["Funny", "Warm", "Romantic", "Serious", "Tense", "Angry", "Sad", "Banter and teasing", "Mysterious", "Mixed"] },
    ] },
    { id: "world", icon: "palette", name: "World", groups: [
      { key: "New places", hidden: true, type: "one", options: ["None", "A new room or building", "A new town", "A dungeon or ruin", "A forest or wild land", "A city", "Another kingdom", "A hidden or secret place"] },
      { key: "Detail level", hidden: true, type: "one", def: 7, options: ["Minimal", "Light", "Light-medium", "Medium", "Medium-rich", "Rich", "Very rich", "Only where it matters"] },
      { key: "World focus", hidden: true, type: "one", def: 2, options: ["Magic rules", "Money and trade", "Food and daily life", "Weather and seasons", "History and legends", "Politics and rulers", "Monsters and creatures", "Guilds and classes"] },
    ] },
    { id: "narration", icon: "play", name: "Narration", groups: [
      { key: "Point of view", type: "one", options: ["Keep the story's current one", "First person (hero)", "First person (heroine)", "First person, swapping between the leads", "Third person close (hero)", "Third person close (heroine)", "Third person close, swapping", "Third person wide", "Storyteller narrator"] },
      { key: "Tense", hidden: true, type: "one", options: ["Keep the story's current one", "Past", "Present"], note: "Only two real tenses exist, so this list is short." },
      { key: "Style", type: "one", options: ["Level-up serial with [system messages]", "Classic fantasy", "Cosy", "Adventure", "Romance-led", "Comedy", "Mystery", "Dark fantasy (ages 13+)", "Epic"] },
    ] },
    { id: "continuity", icon: "shield", name: "Continuity", groups: [
      { key: "Continuity checker must check", hidden: true, type: "many", all: true, options: ["Names", "Levels and classes", "Skills and powers", "Injuries and healing time", "Money and possessions", "Timeline", "Places", "Who knows which secret", "Relationships"] },
    ] },
    { id: "quality", icon: "star", name: "Quality", groups: [
      { key: "Quality checker extra focus", hidden: true, type: "many", def: [0, 1, 8], options: ["Dialogue", "Pacing", "Emotion", "Description", "Originality", "No repetition", "Conflict and stakes", "Foreshadowing", "Chapter endings"] },
    ] },
  ];

  const BOTS = ALL_BOTS.map((b) => ({ ...b, groups: b.groups.filter((g) => !g.hidden) })).filter((b) => b.groups.length);

  const $ = (id) => document.getElementById(id);
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* storage blocked */ } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let bot = read("sv_wheel_bot", "dark-fantasy");
  let openBox = null;

  function defaults() {
    const out = {};
    for (const b of BOTS) for (const g of b.groups) {
      const label = b.name + " – " + g.key;
      if (g.type === "many") out[label] = g.all ? g.options.slice() : (g.def || [0]).map((i) => g.options[i]);
      else out[label] = g.options[g.def || 0];
    }
    return out;
  }
  // Choices are remembered per writing bot, because each bot carries on its own book.
  function loadChoices() {
    const saved = read("sv_wheel_choices_" + bot, {}), base = defaults();
    for (const k of Object.keys(base)) {
      const v = saved[k];
      if (Array.isArray(base[k]) ? Array.isArray(v) && v.length : typeof v === "string" && v) base[k] = v;
    }
    return base;
  }
  let choices = loadChoices();
  const saveChoices = () => write("sv_wheel_choices_" + bot, { ...read("sv_wheel_choices_" + bot, {}), ...choices });

  function build() {
    if ($("botWheelPanel") || !$("botWheelHost")) return;
    const panel = document.createElement("section");
    panel.id = "botWheelPanel"; panel.className = "bot-wheel-panel";
    panel.setAttribute("aria-label", "Bot Wheel");
    $("botWheelHost").append(panel);
    // The wheel itself is also at the top of the Bots page, in plain sight. A tap there opens the same choices.
    const top = document.createElement("section");
    top.id = "botWheelTop"; top.setAttribute("aria-label", "Bot Wheel");
    $("bpPage").before(top);
    render();
  }

  /* Which story: the server says which ones a bot can add to, and which batches stopped part way. */
  let books = [], unfinished = [], server = "loading", asked = 0, canFinish = false;
  window.loadBotBooks = async function () {
    if (typeof isAdmin === "undefined" || !isAdmin) return;
    const turn = ++asked, r = await botCall({ action: "books" });
    if (turn !== asked) return;
    if (Array.isArray(r.data?.books)) { books = r.data.books; unfinished = r.data.unfinished || []; canFinish = r.data.can_finish === true; server = "ready"; }
    else server = r.status === 400 ? "old" : r.status === 401 ? "signin" : "down";
    keepDirection(); render(); renderUnfinished();
    window.botPage?.library?.(server === "ready" ? books : null, unfinished);
    loadTeam();
  };
  window.renderBotWheel = () => { keepDirection(); render(); renderUnfinished(); };
  const mineToWrite = () => books.filter((b) => !b.bot || b.bot === bot);
  function story() {
    const list = mineToWrite(), saved = read("sv_wheel_story_" + bot, null);
    if (saved === "new") return null;
    return list.find((b) => String(b.story_id) === String(saved)) || list.find((b) => b.bot === bot) || null;
  }
  // Called from a story's Options in the Library.
  let wanted = null;
  window.pickBotStory = (id) => { wanted = String(id); useWanted(); };
  function useWanted() {
    const b = wanted && books.find((x) => String(x.story_id) === wanted);
    if (!b) return;
    wanted = null;
    if (b.bot && b.bot !== bot) { bot = b.bot; write("sv_wheel_bot", bot); choices = loadChoices(); }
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
  const SIZES = [1, 3, 5, 10], LENGTHS = [2200, 2500, 2800], AGES = ["Young Adult", "Adult", "Middle Grade"], LEADS = [["deepseek", "DeepSeek"], ["glm", "GLM"]];
  const plural = (n) => n + (n === 1 ? " chapter" : " chapters");
  // Curt set 3,000 words a chapter at most on 26 December 2026, so the bots aim for 2,800. A longer length picked before that does not stay.
  function plan() {
    const saved = read("sv_wheel_plan_" + bot, {}) || {}, has = (list, v, d) => (list.includes(v) ? v : d);
    return { chapters: has(SIZES, saved.chapters, 10), words: has(LENGTHS, saved.length, 2800), genre: has(genres(), saved.genre, ""), audience: has(AGES, saved.audience, AGES[0]), lead: has(LEADS.map(([id]) => id), saved.lead, "deepseek") };
  }
  const setPlan = (change) => write("sv_wheel_plan_" + bot, { ...(read("sv_wheel_plan_" + bot, {}) || {}), ...change });
  const genres = () => [...($("storyGenre")?.options || [])].map((o) => o.value).filter((g) => g && g !== "Other");
  function planPicker(now) {
    const p = plan(), pick = (id, label, items, cur) => `<div><label for="${id}">${label}</label><select id="${id}" class="field">${items.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></div>`;
    return `<div class="bw-gkey" id="bwLeadName">Who writes it?</div>
      <div class="bw-seg" role="radiogroup" aria-labelledby="bwLeadName">${LEADS.map(([id, n]) => `<button type="button" role="radio" aria-checked="${p.lead === id}" class="${p.lead === id ? "on" : ""}" data-lead="${id}">${n}</button>`).join("")}</div>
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
  const nameOf = (id) => id === "romance" ? "Romance" : "Dark Fantasy";

  function summaryLines() {
    return Object.entries(choices).map(([k, v]) => k + ": " + (Array.isArray(v) ? v.join(", ") : v));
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
    const ring = BOTS.map((b, i) => {
      const angle = (i / BOTS.length) * 2 * Math.PI - Math.PI / 2;
      const x = Math.round(Math.cos(angle) * 100), y = Math.round(Math.sin(angle) * 100);
      return `<button type="button" class="bw-node${openBox === b.id ? " on" : ""}" style="transform:translate(${x}px,${y}px)" data-box="${b.id}" aria-pressed="${openBox === b.id}"><b>${ico(b.icon)}</b><span>${esc(b.name)}</span></button>`;
    }).join("");
    const wheel = `<div class="bw-wheel" aria-label="Writing bots">${ring}
        <button type="button" class="bw-center" ${running || server !== "ready" ? "disabled" : ""} data-go="summary"><b>Write</b><span>${plural(size)}</span></button>
      </div>`;
    if ($("botWheelTop")) $("botWheelTop").innerHTML = "<h3>Bot Wheel</h3>" + wheel;
    const box = BOTS.find((b) => b.id === openBox);
    const boxHtml = box ? `<div class="bw-box"><h4>${esc(box.name)} bot</h4>${box.groups.map((g) => {
      const label = box.name + " – " + g.key, cur = choices[label];
      return `<div class="bw-group"><div class="bw-gkey">${esc(g.key)}${g.type === "many" ? ' <span class="small">(pick any, at least one)</span>' : ""}</div><div class="bw-chips">${g.options.map((o) => {
        const on = Array.isArray(cur) ? cur.includes(o) : cur === o;
        return `<button type="button" class="bw-chip${on ? " on" : ""}" aria-pressed="${on}" data-label="${esc(label)}" data-opt="${esc(o)}" data-many="${g.type === "many"}">${esc(o)}</button>`;
      }).join("")}</div>${g.note ? `<p class="small">${esc(g.note)}</p>` : ""}</div>`;
    }).join("")}</div>` : `<p class="small bw-hint">Tap a bot on the wheel to see and change its options. Every list always has one option chosen, and the bots work out the rest from your story.</p>`;

    panel.innerHTML = `
      ${leftOver().map(stoppedCard).join("")}
      <div class="bw-seg" role="radiogroup" aria-label="Which kind of book">
        ${[["dark-fantasy", "Dark Fantasy"], ["romance", "Romance"]].map(([id, n]) => `<button type="button" role="radio" aria-checked="${bot === id}" class="${bot === id ? "on" : ""}" data-bot="${id}">${n}</button>`).join("")}
      </div>
      ${storyPicker()}
      ${planPicker(now)}
      <label for="botWheelDirection">Your direction <span class="small">(optional)</span></label>
      <textarea id="botWheelDirection" class="field" rows="3" maxlength="3000" placeholder="What should happen? e.g. Demi finds out Curtis is secretly rich. Leave empty and the bots follow the options you have selected.">${esc(direction)}</textarea>
      <p class="small bw-note">What you write here steers the chapters and comes first. If it is empty, the bots follow your selected options with only a little freedom.</p>
      ${wheel}
      ${boxHtml}
      ${asking && !running && server === "ready" ? `<div class="bw-summary" id="bwReady"><h4>Ready to write</h4>
        <p class="small"><b>Bot:</b> ${bot === "romance" ? "Romance" : "Dark Fantasy"} · ${plural(size)} of about ${p.words.toLocaleString()} words. Each one is written, checked by a different bot, then put in your private book.</p>
        <p class="small"><b>Story:</b> ${now ? esc(now.title) + ", next " + plural(size) : "A new book" + (p.genre ? ", " + esc(p.genre) : "") + ", " + esc(p.audience)}</p>
        ${left ? `<p class="small"><b>Heads up:</b> this bot has an unfinished batch for ${esc(left.title)}, ${left.chapters_written} of ${plural(left.chapters || 3)} done. Starting this one leaves those chapters behind.${left.moved ? "" : ` To keep them, tap Back, then ${left.working ? "Watch it" : "Carry on"}.`}</p>` : ""}
        <p class="small"><b>Writer:</b> ${LEADS.find(([id]) => id === p.lead)[1]}. The other one checks and steps in if needed. Never more than $${dayCap()} a day and $${cap()} a month.</p>
        <p class="small"><b>Your direction:</b> ${direction.trim() ? esc(direction.trim()) : "None – the selected options guide the bots."}</p>
        <details><summary class="small">Your selected options</summary><ul class="small">${summaryLines().map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>
        <div class="toolbar"><button type="button" class="btn" data-go="start">${left ? "Leave it and start this" : "Start writing"}</button><button type="button" class="btn secondary" data-go="back">Back</button></div></div>` : ""}
      <p class="small bw-note">Finished chapters go into your private book. Nothing is published. All bots follow the same 20 core writing rules.</p>`;
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("#botWheelTop button");
    if (!t) return;
    keepDirection();
    if (t.dataset.box) openBox = t.dataset.box; else asking = true;
    render(); window.botPage.tools("botRunBox");
    $("botWheelPanel").querySelector(t.dataset.box ? ".bw-box" : "#bwReady")?.scrollIntoView({ block: "start" });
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
    if (t.dataset.bot) { keepDirection(); bot = t.dataset.bot; write("sv_wheel_bot", bot); choices = loadChoices(); return render(); }
    if (t.dataset.box) { keepDirection(); openBox = openBox === t.dataset.box ? null : t.dataset.box; return render(); }
    if (t.dataset.opt !== undefined) {
      keepDirection();
      const label = t.dataset.label, opt = t.dataset.opt;
      if (t.dataset.many === "true") {
        const cur = Array.isArray(choices[label]) ? choices[label].slice() : [];
        const i = cur.indexOf(opt);
        if (i >= 0) { if (cur.length === 1) { if (typeof showToast === "function") showToast("Keep at least one selected."); return; } cur.splice(i, 1); } else cur.push(opt);
        choices[label] = cur;
      } else choices[label] = opt;
      saveChoices(); return render();
    }
    if (t.dataset.go === "summary") { keepDirection(); asking = true; render(); return $("bwReady")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    if (t.dataset.go === "back") { keepDirection(); asking = false; return render(); }
    if (t.dataset.go === "start") return start();
  });
  document.addEventListener("change", (e) => {
    const field = { bwWords: "length", bwGenre: "genre", bwAge: "audience" }[e.target?.id];
    if (field) { keepDirection(); setPlan({ [field]: field === "length" ? Number(e.target.value) : e.target.value }); render(); }
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "botStory") { keepDirection(); write("sv_wheel_story_" + bot, e.target.value); render(); } });
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "botWheelDirection") keepDirection(); });

  function keepDirection() {
    const box = $("botWheelDirection");
    if (box) write("sv_wheel_direction_" + bot, box.value.slice(0, 3000));
  }

  async function start() {
    keepDirection(); asking = false;
    if (typeof runBotBatch !== "function") return;
    if (!sb) { showToast("The bots could not be reached. Your choices are saved."); return; }
    const flat = {};
    for (const [k, v] of Object.entries(choices)) flat[k] = Array.isArray(v) ? v.join(", ") : v;
    const wheel = { direction: read("sv_wheel_direction_" + bot, "").trim(), choices: flat };
    const now = story(), left = leftOver().find((u) => u.bot === bot);
    const started = runBotBatch(bot, wheel, { ...plan(), ...(now ? { story_id: now.story_id } : { new_book: true }) }, left?.run_id);
    // The direction was for this batch; options stay selected for next time.
    write("sv_wheel_direction_" + bot, "");
    const box = $("botWheelDirection"); if (box) box.value = "";
    render();
    await started;
  }

  /* Finish this story: every story with no ending yet, and one button that has the bots write on to a proper one. */
  const LONG_ENOUGH = 12; // The bots plan a book of about 12 chapters.
  const toTheEnd = (b) => Math.min(10, Math.max(3, LONG_ENOUGH - (Number(b.chapters) || 1)));
  // Chapters that wait for a yes or no would clash with new ones, because both follow the same last page.
  const inTheWay = (b) => (window.botBooksToRead?.() || []).find((x) => x.story_id === b.story_id && (x.running || (x.unfinished !== false && x.chapters.some((c) => !c.turned_down))));
  function renderUnfinished() {
    const host = $("botFinishBox"), list = $("botFinishList");
    if (!host || !list) return;
    const open = books.filter((b) => !b.ended), ended = books.filter((b) => b.ended);
    host.hidden = !canFinish || !books.length;
    if (host.hidden) return;
    $("botFinishCount").textContent = open.length ? "(" + open.length + ")" : "";
    const size = (b) => (b.chapters ? plural(b.chapters) + " · " : "") + Number(b.words).toLocaleString() + " words";
    list.innerHTML = (open.length ? open.map((b) => {
      const block = inTheWay(b), n = block ? block.chapters.filter((c) => !c.turned_down).length : 0;
      return `<div class="bot-finish"><b>${esc(b.title)}</b> <span class="bot-unfinished">Unfinished</span><p class="small">${size(b)}</p>
        ${block ? `<p class="small">${block.running ? "The bots are writing on this now." : "First approve or turn down the " + plural(n) + " waiting on the page. Then the bots can finish it."}</p>`
          : `<button type="button" class="btn" data-finish="${Number(b.story_id)}">Finish this story</button>`}</div>`;
    }).join("") : '<p class="small">Every story here has an ending.</p>')
      + (ended.length ? `<p class="small"><b>Finished:</b> ${ended.map((b) => esc(b.title)).join(", ")}</p>` : "");
  }
  async function finishStory(id) {
    const b = books.find((x) => x.story_id === id);
    if (!b) return;
    if (typeof botRunning !== "undefined" && botRunning) { showToast("A bot is writing now. Let it finish, or pause it first."); return; }
    if (inTheWay(b)) { renderUnfinished(); showToast("Decide on this story's waiting chapters first."); return; }
    if (b.bot && b.bot !== bot || !b.bot) {
      keepDirection();
      bot = b.bot || (/romance/i.test(b.genre) ? "romance" : "dark-fantasy");
      write("sv_wheel_bot", bot); choices = loadChoices();
    }
    const n = toTheEnd(b), p = plan(), left = leftOver().find((u) => u.bot === bot);
    const yes = await askYes("Finish " + b.title + "?",
      `${LEADS.find(([x]) => x === p.lead)[1]} writes ${plural(n)}, and the last one ends the story. The chapters go into your private book, ready for you to edit. Nothing is published. It stays inside $${dayCap()} a day, so it may take a few days.`
      + (left ? ` This bot also has a stopped batch for ${left.title}. That one stays here to read, but the bot stops working on it.` : ""), "Yes, finish it", "Not yet");
    if (!yes) return;
    asking = false;
    write("sv_wheel_story_" + bot, String(b.story_id));
    const flat = {};
    for (const [k, v] of Object.entries(choices)) flat[k] = Array.isArray(v) ? v.join(", ") : v;
    const started = runBotBatch(bot, { direction: "", choices: flat }, { ...p, chapters: n, story_id: b.story_id, finish: true }, left?.run_id);
    render();
    $("botRunBox").open = true; $("botRunStatus").scrollIntoView({ block: "center", behavior: "smooth" });
    await started;
  }
  document.addEventListener("click", (e) => { const t = e.target.closest?.("[data-finish]"); if (t) finishStory(Number(t.dataset.finish)); });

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
    if (admin) build(); else { $("botWheelPanel")?.remove(); $("botWheelTop")?.remove(); crew = null; if ($("botTeamBox")) { $("botTeamBox").hidden = true; $("botTeamBox").replaceChildren(); } }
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
