/* Map tab: every stadium Georgia has played in since 1980, plus season road trips. */
(function (U) {
  const M = U.map = {};
  const $ = U.$;
  let map, tiles, layer, mode = "all", playing = null;
  const ATHENS = () => U.data.venues.sanford.slice(2);

  // diverging scale: losses (blue) -> even (gray) -> wins (red)
  function wpColor(p) {
    const lerp = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const loss = [91, 141, 239], mid = [120, 120, 130], win = [229, 52, 79];
    const c = p < .5 ? lerp(loss, mid, p / .5) : lerp(mid, win, (p - .5) / .5);
    return `rgb(${c.join(",")})`;
  }

  function setTiles() {
    if (!map) return;
    // OpenStreetMap tiles; dark mode is a CSS filter on the tile pane (see .dark-tiles)
    if (!tiles) tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 18,
    }).addTo(map);
    map.getContainer().classList.toggle("dark-tiles", document.documentElement.dataset.theme !== "light");
  }

  function gamesTable(gs) {
    return `<table><tbody>${gs.slice().reverse().map(g => `<tr data-id="${g.id}" style="cursor:pointer"><td>${g.s}</td><td>${U.logoImg(g.oid).replace('class="lg"', 'style="width:16px;height:16px;vertical-align:middle"')} ${U.esc(g.opp)}</td><td class="${U.res(g)}">${U.res(g)} ${g.pf}-${g.pa}</td></tr>`).join("")}</tbody></table>`;
  }

  function renderAll() {
    layer.clearLayers();
    const from = +$("#map-from").value || U.FIRST_SEASON, to = +$("#map-to").value || U.CURRENT_SEASON;
    const gs = U.data.games.filter(g => g.s >= from && g.s <= to && g.v && U.data.venues[g.v]);
    const byV = new Map();
    gs.forEach(g => { if (!byV.has(g.v)) byV.set(g.v, []); byV.get(g.v).push(g); });
    const entries = [...byV.entries()].sort((a, b) => b[1].length - a[1].length);
    entries.forEach(([v, list]) => {
      const [name, city, lat, lon] = U.data.venues[v], r = U.record(list), p = U.pct(r.w, r.l, r.t);
      const m = L.circleMarker([lat, lon], {
        radius: 5 + Math.sqrt(list.length) * 3.2, color: "#fff", weight: 1.5, fillColor: wpColor(p), fillOpacity: .85,
      }).addTo(layer);
      m.bindTooltip(`<b>${U.esc(name)}</b><br>${U.esc(city)} · ${U.recStr(r)}`, { direction: "top" });
      m.bindPopup(`<h4>${U.esc(name)}</h4><div class="small muted">${U.esc(city)}</div>
        <div style="margin:6px 0"><b>${U.recStr(r)}</b> (${U.pctStr(p)}) · ${list.length} game${list.length > 1 ? "s" : ""}</div>${gamesTable(list)}`);
    });
    // KPIs
    const away = gs.filter(g => g.v !== "sanford");
    const miles = away.reduce((a, g) => a + 2 * U.miles(ATHENS(), U.data.venues[g.v].slice(2)), 0);
    const far = away.slice().sort((a, b) => U.miles(ATHENS(), U.data.venues[b.v].slice(2)) - U.miles(ATHENS(), U.data.venues[a.v].slice(2)))[0];
    const states = new Set(gs.map(g => U.data.venues[g.v][1].split(", ").pop()));
    const roadFav = entries.find(([v]) => v !== "sanford");
    $("#map-summary").textContent = `${entries.length} stadiums · ${gs.length} games · ${from}–${to}`;
    const kpi = (l, v, f) => `<div class="card kpi"><div class="label">${l}</div><div class="value">${v}</div><div class="foot">${f}</div></div>`;
    $("#map-kpis").innerHTML = [
      kpi("Road miles (round trip from Athens)", U.fmt(Math.round(miles)), `${away.length} games away from Sanford`),
      kpi("Stadiums · states", `${entries.length} · ${states.size}`, [...states].sort().join(" ")),
      kpi("Farthest trip", far ? U.fmt(Math.round(U.miles(ATHENS(), U.data.venues[far.v].slice(2)))) + " mi" : "—", far ? `${far.s} vs ${U.esc(far.opp)} · ${U.esc(U.data.venues[far.v][1])}` : ""),
      kpi("Home away from home", roadFav ? U.esc(U.data.venues[roadFav[0]][1]) : "—", roadFav ? `${roadFav[1].length} games · ${U.recStr(U.record(roadFav[1]))}` : ""),
    ].join("");
  }

  function renderTrip(animated) {
    layer.clearLayers(); clearInterval(playing);
    const s = +$("#map-season").value;
    const gs = U.data.bySeason(s).filter(g => g.v && U.data.venues[g.v]);
    if (!gs.length) { $("#map-summary").textContent = "No mapped games for " + s; $("#map-kpis").innerHTML = ""; return; }
    const athens = ATHENS();
    L.marker(athens, { icon: L.divIcon({ className: "", html: '<div class="trip-num" style="background:#000">🏠</div>', iconSize: [22, 22] }) })
      .bindTooltip("Athens, GA — home").addTo(layer);
    const pts = [athens], byVenue = {};
    const draw = i => {
      const g = gs[i], ll = U.data.venues[g.v].slice(2), prev = pts.at(-1);
      L.polyline([prev, ll], { color: U.res(g) === "W" ? "#e5344f" : "#5b8def", weight: 2.5, opacity: .9, className: "flow" }).addTo(layer);
      // One marker per stadium; repeat visits (home games) update its label and tooltip
      const visits = (byVenue[g.v] = byVenue[g.v] || { games: [] });
      visits.games.push([i + 1, g]);
      const lost = visits.games.some(([, x]) => U.res(x) !== "W");
      const label = visits.games.length > 1 ? "×" + visits.games.length : String(i + 1);
      const html = `<div class="trip-num" style="background:${lost ? (visits.games.length > 1 ? "#8a5a9e" : U.res(g) === "L" ? "#5b8def" : "#c9a227") : "#e5344f"};${visits.games.length > 1 ? "width:30px;height:30px;font-size:12px" : ""}">${label}</div>`;
      const tip = visits.games.map(([n, x]) => `${n}. ${U.date(x.d, { month: "short", day: "numeric" })} ${U.vsAt(x)} ${U.esc(x.opp)} — <b>${U.res(x)} ${x.pf}-${x.pa}</b>`).join("<br>") + `<br><span class="small">${U.esc(U.data.venues[g.v][0])}</span>`;
      if (visits.marker) { visits.marker.setIcon(L.divIcon({ className: "", html, iconSize: [30, 30] })); visits.marker.setTooltipContent(tip); }
      else visits.marker = L.marker(ll, { icon: L.divIcon({ className: "", html, iconSize: [22, 22] }), zIndexOffset: 100 })
        .bindTooltip(tip).on("click", () => U.openGame(visits.games.at(-1)[1].id)).addTo(layer);
      pts.push(ll);
    };
    const all = gs.map(g => U.data.venues[g.v].slice(2)).concat([athens]);
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(all).pad(0.15), { maxZoom: 7 });
    if (animated) {
      let i = 0; playing = setInterval(() => { if (i >= gs.length) return clearInterval(playing); draw(i++); }, 650);
    } else gs.forEach((_, i) => draw(i));
    // travel: every non-home game as a round trip from Athens
    const miles = gs.filter(g => g.v !== "sanford").reduce((a, g) => a + 2 * U.miles(athens, U.data.venues[g.v].slice(2)), 0);
    const r = U.record(gs), home = U.record(gs.filter(g => g.site === "H")), road = U.record(gs.filter(g => g.site === "A")), neu = U.record(gs.filter(g => g.site === "N"));
    $("#map-summary").textContent = `${s}: ${U.recStr(r)} · ${U.fmt(Math.round(miles))} travel miles`;
    const kpi = (l, v, f) => `<div class="card kpi"><div class="label">${l}</div><div class="value">${v}</div><div class="foot">${f}</div></div>`;
    $("#map-kpis").innerHTML = [
      kpi("Home", U.recStr(home), "Sanford Stadium"), kpi("Road", U.recStr(road), "true road games"),
      kpi("Neutral", U.recStr(neu), "Jacksonville, Atlanta, bowls"), kpi("Travel miles", U.fmt(Math.round(miles)), "round trips from Athens"),
    ].join("");
  }

  function render() {
    if (mode === "all") { renderAll(); }
    else renderTrip(false);
    $("#map-range-ctl").classList.toggle("hidden", mode !== "all");
    $("#map-season").classList.toggle("hidden", mode !== "trip");
    $("#trip-play").classList.toggle("hidden", mode !== "trip");
  }

  M.show = function () {
    if (!window.L) { $("#map").innerHTML = '<div class="empty">Map library failed to load.</div>'; return; }
    if (!map) {
      map = L.map("map", { worldCopyJump: true, scrollWheelZoom: false }).setView([33.5, -88], 5);
      setTiles();
      layer = L.layerGroup().addTo(map);
      M.leaflet = map;
      const legend = L.control({ position: "bottomright" });
      legend.onAdd = () => { const d = L.DomUtil.create("div", "map-legend");
        d.innerHTML = `<b>Win % at stadium</b><br><i style="background:${wpColor(1)}"></i>100%<br><i style="background:${wpColor(.5)}"></i>50%<br><i style="background:${wpColor(0)}"></i>0%<br><span class="muted">size = games played</span>`; return d; };
      legend.addTo(map);
      map.on("popupopen", e => e.popup.getElement().querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => U.openGame(tr.dataset.id)));
      map.getContainer().addEventListener("click", () => map.scrollWheelZoom.enable(), { once: true });
      $("#map-from").value = U.FIRST_SEASON; $("#map-to").value = U.CURRENT_SEASON;
      $("#map-from").max = $("#map-to").max = U.CURRENT_SEASON; $("#map-to").min = U.FIRST_SEASON;
      $("#map-season").innerHTML = U.data.seasonsList().filter(y => U.data.bySeason(y).length).map(y => `<option>${y}</option>`).join("");
      ["#map-from", "#map-to"].forEach(s => $(s).onchange = render);
      $("#map-season").onchange = () => renderTrip(false);
      $("#trip-play").onclick = () => renderTrip(true);
      U.$$("#map-mode button").forEach(b => b.onclick = () => {
        mode = b.dataset.mode; U.$$("#map-mode button").forEach(x => x.setAttribute("aria-pressed", x === b));
        if (mode === "all") map.setView([33.5, -88], 5);
        render();
      });
      render();
    }
    setTimeout(() => map.invalidateSize(), 50);
  };
  M.retheme = setTiles;
  M.rerender = () => map && render();
})(window.UGA);
