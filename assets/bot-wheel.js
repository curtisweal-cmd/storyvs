/* StoryVerse Bot Wheel
 * A floating wheel beside the Assistant. The owner picks a bot, writes an optional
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
    { id: "plot", icon: "📖", name: "Plot", groups: [
      { key: "What happens", type: "one", options: ["Keep going naturally", "Big fight", "Secret revealed", "Romance moment", "Rival appears", "Villain makes a move", "New quest", "Training or levelling up", "Betrayal", "Rest and recovery chapter"] },
      { key: "Pace", type: "one", def: 3, options: ["Very slow and detailed", "Slow", "Steady", "Balanced", "Brisk", "Fast", "Very fast and punchy", "Builds slow, ends fast"] },
      { key: "Chapter endings", type: "one", options: ["Big cliffhanger", "Shock twist", "Danger ahead", "Secret half-revealed", "Emotional moment", "Soft hook", "Calm ending", "Funny ending"] },
    ] },
    { id: "characters", icon: "🧑", name: "Characters", groups: [
      { key: "Focus on", type: "one", options: ["The main pair", "The hero", "The heroine", "The rival", "The villain", "A mentor or friend", "Side characters", "The whole cast"] },
      { key: "Growth this batch", type: "one", options: ["Level up", "New skill", "New class or title", "Learns a lesson", "Faces a fear", "Loses something", "Earns respect", "Gets hurt and has to recover", "No change"] },
      { key: "Relationship moment", type: "one", options: ["Closer together", "Sweet quiet moment", "Argument", "Misunderstanding", "Jealousy", "Rescue", "Secret shared", "Working as a team", "Apart for a while", "None"] },
    ] },
    { id: "dialogue", icon: "💬", name: "Dialogue", groups: [
      { key: "Amount of talking", type: "one", def: 3, options: ["Very little", "Light", "Some", "Balanced", "Plenty", "Lots", "Mostly dialogue", "Varies by scene"] },
      { key: "Tone", type: "one", def: 9, options: ["Funny", "Warm", "Romantic", "Serious", "Tense", "Angry", "Sad", "Banter and teasing", "Mysterious", "Mixed"] },
    ] },
    { id: "world", icon: "🌍", name: "World", groups: [
      { key: "New places", type: "one", options: ["None", "A new room or building", "A new town", "A dungeon or ruin", "A forest or wild land", "A city", "Another kingdom", "A hidden or secret place"] },
      { key: "Detail level", type: "one", def: 7, options: ["Minimal", "Light", "Light-medium", "Medium", "Medium-rich", "Rich", "Very rich", "Only where it matters"] },
      { key: "World focus", type: "one", def: 2, options: ["Magic rules", "Money and trade", "Food and daily life", "Weather and seasons", "History and legends", "Politics and rulers", "Monsters and creatures", "Guilds and classes"] },
    ] },
    { id: "narration", icon: "🎙", name: "Narration", groups: [
      { key: "Point of view", type: "one", options: ["Keep the story's current one", "First person (hero)", "First person (heroine)", "First person, swapping between the leads", "Third person close (hero)", "Third person close (heroine)", "Third person close, swapping", "Third person wide", "Storyteller narrator"] },
      { key: "Tense", type: "one", options: ["Keep the story's current one", "Past", "Present"], note: "Only two real tenses exist, so this list is short." },
      { key: "Style", type: "one", options: ["Level-up serial with [system messages]", "Classic fantasy", "Cosy", "Adventure", "Romance-led", "Comedy", "Mystery", "Dark fantasy (ages 13+)", "Epic"] },
    ] },
    { id: "continuity", icon: "🔗", name: "Continuity", groups: [
      { key: "Continuity checker must check", type: "many", all: true, options: ["Names", "Levels and classes", "Skills and powers", "Injuries and healing time", "Money and possessions", "Timeline", "Places", "Who knows which secret", "Relationships"] },
    ] },
    { id: "quality", icon: "✅", name: "Quality", groups: [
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
    if ($("botWheelBtn")) return;
    const btn = document.createElement("button");
    btn.id = "botWheelBtn"; btn.type = "button"; btn.className = "bot-wheel-btn";
    btn.setAttribute("aria-controls", "botWheelPanel"); btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "Open the Bot Wheel");
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M12 2.8v6.6M12 14.6v6.6M2.8 12h6.6M14.6 12h6.6M5.5 5.5l4.7 4.7M13.8 13.8l4.7 4.7M18.5 5.5l-4.7 4.7M10.2 13.8l-4.7 4.7" stroke="currentColor" stroke-width="1.6"/></svg><span>Bots</span>';
    btn.onclick = () => toggle();
    const panel = document.createElement("section");
    panel.id = "botWheelPanel"; panel.className = "bot-wheel-panel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Bot Wheel");
    document.body.append(btn, panel);
    applyPosition();
    render();
    // Mirror the batch progress from the Approvals screen.
    const status = $("botRunStatus");
    if (status) new MutationObserver(() => { const s = $("botWheelStatus"); if (s) s.textContent = status.textContent; }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  function applyPosition() {
    const pos = read("sv_wheel_pos", "left");
    document.body.classList.toggle("bot-wheel-middle", pos === "middle");
  }

  function toggle(force) {
    const panel = $("botWheelPanel"), btn = $("botWheelBtn");
    if (!panel) return;
    const open = typeof force === "boolean" ? force : panel.hidden;
    panel.hidden = !open; btn.setAttribute("aria-expanded", String(open));
    if (open) { if (typeof toggleWriterMenu === "function") toggleWriterMenu(false); render(); }
  }
  window.toggleBotWheel = toggle;

  function summaryLines() {
    return Object.entries(choices).map(([k, v]) => k + ": " + (Array.isArray(v) ? v.join(", ") : v));
  }

  function render(view) {
    const panel = $("botWheelPanel");
    if (!panel) return;
    const direction = read("sv_wheel_direction_" + bot, "");
    const pos = read("sv_wheel_pos", "left");
    const running = typeof botRunning !== "undefined" && botRunning;
    const ring = BOTS.map((b, i) => {
      const angle = (i / BOTS.length) * 2 * Math.PI - Math.PI / 2;
      const x = Math.round(Math.cos(angle) * 100), y = Math.round(Math.sin(angle) * 100);
      return `<button type="button" class="bw-node${openBox === b.id ? " on" : ""}" style="transform:translate(${x}px,${y}px)" data-box="${b.id}" aria-pressed="${openBox === b.id}"><b>${b.icon}</b><span>${esc(b.name)}</span></button>`;
    }).join("");
    const box = BOTS.find((b) => b.id === openBox);
    const boxHtml = box ? `<div class="bw-box"><h4>${box.icon} ${esc(box.name)} bot</h4>${box.groups.map((g) => {
      const label = box.name + " – " + g.key, cur = choices[label];
      return `<div class="bw-group"><div class="bw-gkey">${esc(g.key)}${g.type === "many" ? ' <span class="small">(pick any, at least one)</span>' : ""}</div><div class="bw-chips">${g.options.map((o) => {
        const on = Array.isArray(cur) ? cur.includes(o) : cur === o;
        return `<button type="button" class="bw-chip${on ? " on" : ""}" aria-pressed="${on}" data-label="${esc(label)}" data-opt="${esc(o)}" data-many="${g.type === "many"}">${esc(o)}</button>`;
      }).join("")}</div>${g.note ? `<p class="small">${esc(g.note)}</p>` : ""}</div>`;
    }).join("")}</div>` : `<p class="small bw-hint">Tap a bot on the wheel to see and change its options. Every list always has one option chosen, so the bots are always guided.</p>`;

    panel.innerHTML = `
      <div class="bw-head"><strong>☸ Bot Wheel</strong>
        <div class="bw-headbtns"><button type="button" class="bw-pos" data-pos="${pos === "middle" ? "left" : "middle"}" title="Move the wheel button">${pos === "middle" ? "⇤ Left" : "⇹ Middle"}</button><button type="button" class="bw-close" aria-label="Close the Bot Wheel">✕</button></div></div>
      <div class="bw-seg" role="radiogroup" aria-label="Which bot writes">
        ${[["dark-fantasy", "Dark Fantasy"], ["romance", "Romance"]].map(([id, n]) => `<button type="button" role="radio" aria-checked="${bot === id}" class="${bot === id ? "on" : ""}" data-bot="${id}">${n}</button>`).join("")}
      </div>
      <label for="botWheelDirection">Your direction <span class="small">(optional)</span></label>
      <textarea id="botWheelDirection" class="field" rows="3" maxlength="3000" placeholder="What should happen? e.g. Demi finds out Curtis is secretly rich. Leave empty and the bots follow the options you have selected.">${esc(direction)}</textarea>
      <p class="small bw-note">What you write here steers the chapters and comes first. If it is empty, the bots follow your selected options with only a little freedom.</p>
      <div class="bw-wheel" aria-label="Writing bots">${ring}
        <button type="button" class="bw-center" ${running ? "disabled" : ""} data-go="summary"><b>Write</b><span>3 chapters</span></button>
      </div>
      ${boxHtml}
      ${view === "summary" ? `<div class="bw-summary"><h4>Ready to write</h4>
        <p class="small"><b>Bot:</b> ${bot === "romance" ? "Romance" : "Dark Fantasy"} · 3 chapters, written and checked one at a time, then held for your approval.</p>
        <p class="small"><b>Your direction:</b> ${direction.trim() ? esc(direction.trim()) : "None – the selected options guide the bots."}</p>
        <details><summary class="small">Your selected options</summary><ul class="small">${summaryLines().map((l) => `<li>${esc(l)}</li>`).join("")}</ul></details>
        <div class="toolbar"><button type="button" class="btn" data-go="start">Start writing</button><button type="button" class="btn secondary" data-go="back">Back</button></div></div>` : ""}
      <p class="small" id="botWheelStatus" role="status">${esc($("botRunStatus")?.textContent || "")}</p>
      <p class="small bw-note">Nothing is published until you approve it in Account › Admin panel › Approvals. All bots follow the same 20 core writing rules.</p>`;
  }

  document.addEventListener("click", (e) => {
    const panel = $("botWheelPanel");
    if (!panel || !panel.contains(e.target)) return;
    const t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("bw-close")) return toggle(false);
    if (t.dataset.pos) { write("sv_wheel_pos", t.dataset.pos); applyPosition(); return render(); }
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
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "botWheelDirection") keepDirection(); });

  function keepDirection() {
    const box = $("botWheelDirection");
    if (box) write("sv_wheel_direction_" + bot, box.value.slice(0, 3000));
  }

  async function start() {
    keepDirection();
    if (typeof runBotBatch !== "function") return;
    const flat = {};
    for (const [k, v] of Object.entries(choices)) flat[k] = Array.isArray(v) ? v.join(", ") : v;
    const wheel = { direction: read("sv_wheel_direction_" + bot, "").trim(), choices: flat };
    render();
    const started = runBotBatch(bot, wheel, true);
    // The direction was for this batch; options stay selected for next time.
    write("sv_wheel_direction_" + bot, "");
    await started;
    render();
  }

  function sync() {
    const admin = typeof isAdmin !== "undefined" && isAdmin === true;
    document.body.classList.toggle("bot-wheel-on", admin);
    if (admin) build(); else toggle(false);
  }
  if (typeof checkAdmin === "function") {
    const original = checkAdmin;
    window.checkAdmin = async function () { const r = await original.apply(this, arguments); sync(); return r; };
  }
  document.addEventListener("visibilitychange", sync);
  setTimeout(sync, 0); setTimeout(sync, 2500);
})();
