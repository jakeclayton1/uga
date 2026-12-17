/* Wiring: tabs, theme, trophies, lazy rendering. */
(function (U) {
  const $ = U.$;
  const renderers = {
    gameday: null,
    season: () => U.season.rerender(),
    history: () => U.history.render(),
    map: () => U.map.show(),
    rivals: () => U.rivals.render(),
    records: () => U.records.render(),
  };
  const rendered = new Set();
  let active = "gameday";

  function renderTab(name, force) {
    if (!renderers[name] || (!force && rendered.has(name))) return;
    rendered.add(name);
    try { renderers[name](); } catch (e) { console.error(name, e); }
  }

  U.showTab = function (name, push = true) {
    if (!document.getElementById("panel-" + name)) name = "gameday";
    active = name;
    U.$$("nav.tabs [role=tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === name));
    U.$$(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + name));
    if (push) history.replaceState(null, "", "#" + name);
    renderTab(name);
    if (name === "map") U.map.show();
  };

  function trophies() {
    const t = U.titles(U.data.games);
    const yrs = a => a.map(y => "'" + String(y).slice(2)).join(" ");
    $("#trophies").innerHTML = `
      <div class="trophy" title="${t.nat.join(", ")}"><b>${t.nat.length}</b><span>Natl titles</span><small>${yrs(t.nat)}</small></div>
      <div class="trophy" title="${t.sec.join(", ")}"><b>${t.sec.length}</b><span>SEC titles</span><small>since 1980</small></div>
      <div class="trophy"><b>${U.recStr(U.record(U.data.games))}</b><span>Since 1980</span><small>${U.data.games.length} games</small></div>`;
  }

  function theme() {
    const saved = localStorage.getItem("uga-theme");
    if (saved) document.documentElement.dataset.theme = saved;
    $("#theme-btn").onclick = () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      document.documentElement.dataset.theme = next; localStorage.setItem("uga-theme", next);
      U.map.retheme();
      rendered.clear(); renderTab(active, true);
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    theme();
    U.$$("nav.tabs [role=tab]").forEach(b => b.onclick = () => U.showTab(b.dataset.tab));
    U.season.init(); U.rivals.init();
    trophies();
    U.showTab((location.hash || "#gameday").slice(1), false);
    U.gameday.init();

    // Once live ESPN seasons are merged, refresh anything already drawn
    U.data.ready.then(d => {
      trophies();
      $("#data-note").textContent = d.liveAdded
        ? `History bundled through ${d.lastBundled}; ${d.liveAdded} games since then loaded live from ESPN.`
        : `History bundled through ${d.lastBundled}. Newer seasons load live from ESPN when it is reachable.`;
      const was = [...rendered]; rendered.clear();
      was.forEach(n => n === active ? renderTab(n, true) : null);
      if (active === "map") U.map.rerender();
    });

    let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (active !== "map" && active !== "gameday") renderTab(active, true); }, 200); });
    addEventListener("keydown", e => {
      if (e.target.matches("input, select, textarea") || $("#game-modal").open) return;
      const tabs = Object.keys(renderers), i = tabs.indexOf(active);
      if (e.key === "ArrowRight" && e.altKey) U.showTab(tabs[(i + 1) % tabs.length]);
      if (e.key === "ArrowLeft" && e.altKey) U.showTab(tabs[(i + tabs.length - 1) % tabs.length]);
    });
  });
})(window.UGA);
