/* Rivals tab: spotlight cards + sortable head-to-head table. */
(function (U) {
  const R = U.rivals = {};
  const $ = U.$;
  const RIVALS = [
    { opp: "Florida", nick: "World's Largest Outdoor Cocktail Party" },
    { opp: "Auburn", nick: "Deep South's Oldest Rivalry" },
    { opp: "Georgia Tech", nick: "Clean, Old-Fashioned Hate" },
    { opp: "Tennessee", nick: "The Third Saturday in… September" },
    { opp: "South Carolina", nick: "Border war" },
    { opp: "Alabama", nick: "The SEC heavyweight" },
  ];
  let sortKey = "g", sortDir = -1;

  function streakOf(gs) {
    if (!gs.length) return "";
    const r = U.res(gs.at(-1)); let n = 0;
    for (let i = gs.length - 1; i >= 0 && U.res(gs[i]) === r; i--) n++;
    return r + n;
  }

  R.render = function () {
    const G = U.data.games;
    $("#rival-cards").innerHTML = RIVALS.map(rv => {
      const gs = G.filter(g => g.opp === rv.opp);
      if (!gs.length) return "";
      const r = U.record(gs), oid = gs[0].oid, color = U.data.oppColor(rv.opp) || "#666";
      const best = gs.slice().sort((a, b) => (b.pf - b.pa) - (a.pf - a.pa))[0];
      const worst = gs.slice().sort((a, b) => (a.pf - a.pa) - (b.pf - b.pa))[0];
      const decades = [1980, 1990, 2000, 2010, 2020].map(d => { const x = U.record(gs.filter(g => g.s >= d && g.s < d + 10)); return x.w + x.l + x.t ? `<span class="tag">${d}s ${U.recStr(x)}</span>` : ""; }).join(" ");
      const yrs = []; for (let y = U.FIRST_SEASON; y <= (U.data.loadedThrough || U.CURRENT_SEASON); y++) yrs.push(y);
      const strip = yrs.map(y => { const g = gs.filter(x => x.s === y);
        return g.length ? g.map(x => `<i class="${U.res(x)}" data-id="${x.id}" title="${y}: ${U.res(x)} ${x.pf}-${x.pa}"></i>`).join("") : `<i class="N" title="${y}: no game"></i>`; }).join("");
      return `<div class="card rival" style="--rc:${color}">
        <div class="hd">${U.logoImg(oid, "")}<div><b>${U.esc(rv.opp)}</b><div class="nick">${U.esc(rv.nick)}</div></div>
          <div style="margin-left:auto;text-align:right"><div class="series">${U.recStr(r)}</div><div class="small muted">streak ${streakOf(gs)}</div></div></div>
        <div class="strip" style="margin:10px 0">${strip}</div>
        <div class="small muted">Best: <a href="#" data-id="${best.id}">${best.s} ${best.pf}-${best.pa}</a> · Worst: <a href="#" data-id="${worst.id}">${worst.s} ${worst.pf}-${worst.pa}</a></div>
        <div style="margin-top:8px;display:flex;gap:4px;flex-wrap:wrap">${decades}</div></div>`;
    }).join("");
    U.$$("#rival-cards [data-id]").forEach(el => el.onclick = e => { e.preventDefault(); U.openGame(el.dataset.id); });
    renderTable();
  };

  function rows() {
    const m = new Map();
    U.data.games.forEach(g => { const k = g.oid || g.opp; if (!m.has(k)) m.set(k, []); m.get(k).push(g); });
    return [...m.values()].map(gs => {
      const r = U.record(gs), last = gs.at(-1);
      return { opp: last.opp, oid: last.oid, gs, g: gs.length, w: r.w, r, pct: U.pct(r.w, r.l, r.t),
        avg: gs.reduce((a, g) => a + g.pf - g.pa, 0) / gs.length, last: last.d };
    });
  }

  function renderTable() {
    const q = $("#opp-search").value.trim().toLowerCase();
    const list = rows().filter(r => !q || r.opp.toLowerCase().includes(q)).sort((a, b) => {
      const x = a[sortKey], y = b[sortKey];
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * sortDir || b.g - a.g;
    });
    $("#h2h tbody").innerHTML = list.map(r => `<tr data-opp="${U.esc(r.opp)}"><td>${U.logoImg(r.oid)}${U.esc(r.opp)}</td><td class="num">${r.g}</td><td class="num">${U.recStr(r.r)}</td>
      <td class="num">${U.pctStr(r.pct)}</td><td class="num ${r.avg > 0 ? "W" : r.avg < 0 ? "L" : ""}">${r.avg > 0 ? "+" : ""}${r.avg.toFixed(1)}</td>
      <td><div class="strip">${r.gs.slice(-10).map(g => `<i class="${U.res(g)}" data-id="${g.id}" title="${g.s}: ${U.res(g)} ${g.pf}-${g.pa}"></i>`).join("")}</div></td>
      <td>${U.date(r.last)}</td></tr>`).join("");
    U.$$("#h2h tbody i[data-id]").forEach(i => i.onclick = e => { e.stopPropagation(); U.openGame(i.dataset.id); });
    U.$$("#h2h tbody tr").forEach(tr => tr.onclick = () => { const r = list.find(x => x.opp === tr.dataset.opp); U.openGame(r.gs.at(-1).id); });
  }

  R.init = function () {
    $("#opp-search").oninput = renderTable;
    U.$$("#h2h th[data-sort]").forEach(th => th.onclick = () => {
      const k = th.dataset.sort; sortDir = sortKey === k ? -sortDir : (k === "opp" ? 1 : -1); sortKey = k; renderTable();
    });
  };
})(window.UGA);
