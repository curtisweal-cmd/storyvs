/* StoryVerse Bot Wheel
 * Lives in Admin page › Bots. The owner picks a bot and a story, writes an optional
 * direction, sets each writing bot's options, and starts a three-chapter batch.
 * The batch runs through the existing story-bot pipeline and always waits in
 * Approvals: nothing is published until the owner approves it.
 *
 * Every option list always has one choice selected, so the bots are always guided.
 * The direction box is optional: when it is empty the selected options guide the bots.
 */
(function () {
  "use strict";

  // Each bot box: groups of options. type "one" = exactly one selected, "many" = at least one.
  const BOTS = [
    { id: "plot", icon: "open", name: "Plot", groups: [
      { key: "What happens", type: "one", options: ["Keep going naturally", "Big fight", "Secret revealed", "Romance moment", "Rival appears", "Villain makes a move", "New quest", "Training or levelling up", "Betrayal", "Rest and recovery chapter"] },
      { key: "Pace", type: "one", def: 3, options: ["Very slow and detailed", "Slow", "Steady", "Balanced", "Brisk", "Fast", "Very fast and punchy", "Builds slow, ends fast"] },
      { key: "Chapter endings", type: "one", options: ["Big cliffhanger", "Shock twist", "Danger ahead", "Secret half-revealed", "Emotional moment", "Soft hook", "Calm ending", "Funny ending"] },
    ] },
    { id: "characters", icon: "user", name: "Characters", groups: [
      { key: "Focus on", type: "one", options: ["The main pair", "The hero", "The heroine", "The rival", "The villain", "A mentor or friend", "Side characters", "The whole cast"] },
      { key: "Growth this batch", type: "one", options: ["Level up", "New skill", "New class or title", "Learns a lesson", "Faces a fear", "Loses something", "Earns respect", "Gets hurt and has to recover", "No change"] },
      { key: "Relationship moment", type: "one", options: ["Closer together", "Sweet quiet moment", "Argument", "Misunderstanding", "Jealousy", "Rescue", "Secret shared", "Working as a team", "Apart for a while", "None"] },
    ] },
    { id: "dialogue", icon: "chat", name: "Dialogue", groups: [
      { key: "Amount of talking", type: "one", def: 3, options: ["Very little", "Light", "Some", "Balanced", "Plenty", "Lots", "Mostly dialogue", "Varies by scene"] },
      { key: "Tone", type: "one", def: 9, options: ["Funny", "Warm", "Romantic", "Serious", "Tense", "Angry", "Sad", "Banter and teasing", "Mysterious", "Mixed"] },
    ] },
    { id: "world", icon: "palette", name: "World", groups: [
      { key: "New places", type: "one", options: ["None", "A new room or building", "A new town", "A dungeon or ruin", "A forest or wild land", "A city", "Another kingdom", "A hidden or secret place"] },
      { key: "Detail level", type: "one", def: 7, options: ["Minimal", "Light", "Light-medium", "Medium", "Medium-rich", "Rich", "Very rich", "Only where it matters"] },
      { key: "World focus", type: "one", def: 2, options: ["Magic rules", "Money and trade", "Food and daily life", "Weather and seasons", "History and legends", "Politics and rulers", "Monsters and creatures", "Guilds and classes"] },
    ] },
    { id: "narration", icon: "play", name: "Narration", groups: [
      { key: "Point of view", type: "one", options: ["Keep the story's current one", "First person (hero)", "First person (heroine)", "First person, swapping between the leads", "Third person close (hero)", "Third person close (heroine)", "Third person close, swapping", "Third person wide", "Storyteller narrator"] },
      { key: "Tense", type: "one", options: ["Keep the story's current one", "Past", "Present"], note: "Only two real tenses exist, so this list is short." },
      { key: "Style", type: "one", options: ["Level-up serial with [system messages]", "Classic fantasy", "Cosy", "Adventure", "Romance-led", "Comedy", "Mystery", "Dark fantasy (ages 13+)", "Epic"] },
    ] },
    { id: "continuity", icon: "shield", name: "Continuity", groups: [
      { key: "Continuity checker must check", type: "many", all: true, options: ["Names", "Levels and classes", "Skills and powers", "Injuries and healing time", "Money and possessions", "Timeline", "Places", "Who knows which secret", "Relationships"] },
    ] },
    { id: "quality", icon: "star", name: "Quality", groups: [
      { key: "Quality checker extra focus", type: "many", def: [0, 1, 8], options: ["Dialogue", "Pacing", "Emotion", "Description", "Originality", "No repetition", "Conflict and stakes", "Foreshadowing", "Chapter endings"] },
    ] },
  ];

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
  const saveChoices = () => write("sv_wheel_choices_" + bot, choices);

  function build() {
    if ($("botWheelPanel") || !$("botWheelHost")) return;
    const panel = document.createElement("section");
    panel.id = "botWheelPanel"; panel.className = "bot-wheel-panel";
    panel.setAttribute("aria-label", "Bot Wheel");
    $("botWheelHost").append(panel);
    render();
  }

  /* Which story: the server says which ones a bot can add to, and which batches stopped part way. */
  let books = [], unfinished = [], server = "loading", asked = 0;
  window.loadBotBooks = async function () {
    if (typeof isAdmin === "undefined" || !isAdmin) return;
    const turn = ++asked, r = await botCall({ action: "books" });
    if (turn !== asked) return;
    if (Array.isArray(r.data?.books)) { books = r.data.books; unfinished = r.data.unfinished || []; server = "ready"; }
    else server = r.status === 400 ? "old" : r.status === 401 ? "signin" : "down";
    keepDirection(); render();
  };
  window.renderBotWheel = () => { keepDirection(); render(); };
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
  const leftOver = () => typeof botRunning !== "undefined" && botRunning ? [] : unfinished;
  const nameOf = (id) => id === "romance" ? "Romance" : "Dark Fantasy";

  function summaryLines() {
    return Object.entries(choices).map(([k, v]) => k + ": " + (Array.isArray(v) ? v.join(", ") : v));
  }

  function render(view) {
    const panel = $("botWheelPanel");
    if (!panel) return;
    const direction = read("sv_wheel_direction_" + bot, "");
    useWanted();
    const now = story(), left = leftOver().find((u) => u.bot === bot);
    const running = typeof botRunning !== "undefined" && botRunning;
    const ring = BOTS.map((b, i) => {
      const angle = (i / BOTS.length) * 2 * Math.PI - Math.PI / 2;
      const x = Math.round(Math.cos(angle) * 100), y = Math.round(Math.sin(angle) * 100);
      return `<button type="button" class="bw-node${openBox === b.id ? " on" : ""}" style="transform:translate(${x}px,${y}px)" data-box="${b.id}" aria-pressed="${openBox === b.id}"><b>${ico(b.icon)}</b><span>${esc(b.name)}</span></button>`;
    }).join("");
    const box = BOTS.find((b) => b.id === openBox);
    const boxHtml = box ? `<div class="bw-box"><h4>${esc(box.name)} bot</h4>${box.groups.map((g) => {
      const label = box.name + " – " + g.key, cur = choices[label];
      return `<div class="bw-group"><div class="bw-gkey">${esc(g.key)}${g.type === "many" ? ' <span class="small">(pick any, at least one)</span>' : ""}</div><div class="bw-chips">${g.options.map((o) => {
        const on = Array.isArray(cur) ? cur.includes(o) : cur === o;
        return `<button type="button" class="bw-chip${on ? " on" : ""}" aria-pressed="${on}" data-label="${esc(label)}" data-opt="${esc(o)}" data-many="${g.type === "many"}">${esc(o)}</button>`;
      }).join("")}</div>${g.note ? `<p class="small">${esc(g.note)}</p>` : ""}</div>`;
    }).join("")}</div>` : `<p class="small bw-hint">Tap a bot on the wheel to see and change its options. Every list always has one option chosen, so the bots are always guided.</p>`;

    panel.innerHTML = `
      ${leftOver().map((u) => `<div class="bw-summary"><b>${nameOf(u.bot)}: ${esc(u.title)}</b><p class="small">${u.chapters_written} of 3 chapters done. ${u.working ? "It is writing now." : "It stopped part way."} You can approve it when all 3 are done.</p><button type="button" class="btn secondary" data-carry="${esc(u.run_id)}" data-carry-bot="${esc(u.bot)}">${u.working ? "Watch it" : "Carry on"}</button></div>`).join("")}
      <div class="bw-seg" role="radiogroup" aria-label="Which bot writes">
        ${[["dark-fantasy", "Dark Fantasy"], ["romance", "Romance"]].map(([id, n]) => `<button type="button" role="radio" aria-checked="${bot === id}" class="${bot === id ? "on" : ""}" data-bot="${id}">${n}</button>`).join("")}
      </div>
      ${storyPicker()}
      <label for="botWheelDirection">Your direction <span class="small">(optional)</span></label>
      <textarea id="botWheelDirection" class="field" rows="3" maxlength="3000" placeholder="What should happen? e.g. Demi finds out Curtis is secretly rich. Leave empty and the bots follow the options you have selected.">${esc(direction)}</textarea>
      <p class="small bw-note">What you write here steers the chapters and comes first. If it is empty, the bots follow your selected options with only a little freedom.</p>
      <div class="bw-wheel" aria-label="Writing bots">${ring}
        <button type="button" class="bw-center" ${running || server !== "ready" ? "disabled" : ""} data-go="summary"><b>Write</b><span>3 chapters</span></button>
      </div>
      ${boxHtml}
      ${view === "summary" ? `<div class="bw-summary"><h4>Ready to write</h4>
        <p class="small"><b>Bot:</b> ${bot === "romance" ? "Romance" : "Dark Fantasy"} · 3 chapters, written and checked one at a time, then held for your approval.</p>
        <p class="small"><b>Story:</b> ${now ? esc(now.title) + ", next 3 chapters" : "A new book"}</p>
        ${left ? `<p class="small"><b>Heads up:</b> this bot has an unfinished batch for ${esc(left.title)}, ${left.chapters_written} of 3 chapters done. Starting this one leaves those chapters behind. To keep them, tap Back, then ${left.working ? "Watch it" : "Carry on"}.</p>` : ""}
        <p class="small">This uses your AI keys, within the monthly limit.</p>
        <p class="small"><b>Your direction:</b> ${direction.trim() ? esc(direction.trim()) : "None – the selected options guide the bots."}</p>
        <details><summary class="small">Your selected options</summary><ul class="small">${summaryLines().map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>
        <div class="toolbar"><button type="button" class="btn" data-go="start">${left ? "Leave it and start this" : "Start writing"}</button><button type="button" class="btn secondary" data-go="back">Back</button></div></div>` : ""}
      <p class="small bw-note">Finished chapters wait for you at the top of this page. All bots follow the same 20 core writing rules.</p>`;
  }

  document.addEventListener("click", (e) => {
    const panel = $("botWheelPanel");
    if (!panel || !panel.contains(e.target)) return;
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.carry) { carryOnBot(t.dataset.carryBot, t.dataset.carry); return; }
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
    if (t.dataset.go === "summary") { keepDirection(); render("summary"); return document.querySelector(".bw-summary")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    if (t.dataset.go === "back") { keepDirection(); return render(); }
    if (t.dataset.go === "start") return start();
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "botStory") { keepDirection(); write("sv_wheel_story_" + bot, e.target.value); render(); } });
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "botWheelDirection") keepDirection(); });

  function keepDirection() {
    const box = $("botWheelDirection");
    if (box) write("sv_wheel_direction_" + bot, box.value.slice(0, 3000));
  }

  async function start() {
    keepDirection();
    if (typeof runBotBatch !== "function") return;
    if (!sb) { showToast("The bots could not be reached. Your choices are saved."); return; }
    const flat = {};
    for (const [k, v] of Object.entries(choices)) flat[k] = Array.isArray(v) ? v.join(", ") : v;
    const wheel = { direction: read("sv_wheel_direction_" + bot, "").trim(), choices: flat };
    const now = story(), left = leftOver().find((u) => u.bot === bot);
    const started = runBotBatch(bot, wheel, now ? { story_id: now.story_id } : { new_book: true }, left?.run_id);
    // The direction was for this batch; options stay selected for next time.
    write("sv_wheel_direction_" + bot, "");
    const box = $("botWheelDirection"); if (box) box.value = "";
    render();
    await started;
  }

  function sync() {
    const admin = typeof isAdmin !== "undefined" && isAdmin === true;
    if (admin) build(); else $("botWheelPanel")?.remove();
    if ($("rowBots")) $("rowBots").hidden = !admin;
  }
  if (typeof checkAdmin === "function") {
    const original = checkAdmin;
    window.checkAdmin = async function () { const r = await original.apply(this, arguments); sync(); return r; };
  }
  document.addEventListener("visibilitychange", sync);
  setTimeout(sync, 0); setTimeout(sync, 2500);
})();
