/* What the paid AI has used, in a thin row on the Writing page. Only the owner sees it.
   Today counts against the daily limit. The month also holds the $5 Cloudflare plan. */
(function () {
  "use strict";
  const page = document.querySelector("#write .ws-page"); if (!page) return;
  const row = document.createElement("div"); row.id = "moneyPanel"; row.hidden = true; row.setAttribute("role", "status"); row.setAttribute("aria-label", "What the paid AI has used");
  page.before(row);
  const dollars = (cents) => "$" + (Math.max(0, Number(cents) || 0) / 100).toFixed(2).replace(/\.00$/, "");
  const owner = () => typeof isAdmin !== "undefined" && isAdmin;
  let at = 0, busy = false;
  function part(name, used, limit) {
    const box = document.createElement("div"), text = document.createElement("span"), much = document.createElement("b"), bar = document.createElement("i"), fill = document.createElement("i");
    much.textContent = "$" + (used / 100).toFixed(2); text.append(name + " ", much, " of " + dollars(limit));
    fill.style.width = Math.min(100, limit ? used / limit * 100 : 0) + "%"; bar.append(fill); box.append(text, bar);
    if (used >= limit * 0.9) box.className = "full"; return box;
  }
  async function load(force) {
    if (!owner()) { row.hidden = true; row.replaceChildren(); at = 0; return; }
    if (busy || !document.getElementById("write").classList.contains("active") || (!force && Date.now() - at < 60000)) return;
    busy = true;
    try {
      const { data } = await botCall({ action: "money" });
      // No answer: the last numbers stay, and nothing is made up.
      if (!owner() || !Number.isFinite(data?.today_cents) || !Number.isFinite(data?.spent_cents)) return;
      at = Date.now(); const plan = Number(data.plan_cents) || 0;
      row.replaceChildren(part("Today", data.today_cents, data.day_cap_cents), part("This month", data.spent_cents + plan, data.cap_cents + plan)); row.hidden = false;
    } catch (_) { /* tried again the next time */ } finally { busy = false; }
  }
  const base = go; go = function (...args) { const r = base.apply(this, args); load(); return r; };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 30000);
  window.moneyPanel = load;
})();
