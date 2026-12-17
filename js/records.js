/* Records & Fun: on this day, streaks, scorigami, leaderboards. */
(function (U) {
  const Rc = U.records = {};
  const $ = U.$;

  const li = (g, right) => `<li data-id="${g.id}">${U.logoImg(g.oid)}<div><b>${g.s}</b> ${U.vsAt(g)} ${U.esc(g.opp)}<div class="small muted">${U.date(g.d)}</div></div><span class="r">${right}</span></li>`;
  const score = g => `<span class="${U.res(g)}">${U.res(g)}</span> ${g.pf}-${g.pa}`;

  function onThisDay(G) {
    const now = new Date(), md = d => d.slice(5);
    const key = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    $("#otd-date").textContent = now.toLocaleDateString(undefined, { month: "long", day: "numeric" });
    let list = G.filter(g => md(g.d) === key), label = "";
    if (!list.length) {
      // nearest games within a week either side
      const dist = g => { const a = new Date("2000-" + md(g.d)), b = new Date("2000-" + key); return Math.abs(a - b) / 864e5; };
      list = G.filter(g => dist(g) <= 7).sort((a, b) => dist(a) - dist(b)).slice(0, 6);
      label = list.length ? '<div class="small muted">No game on this exact date — here is this week in Georgia history:</div>' : "";
    }
    $("#otd").innerHTML = label + (list.length ? list.sort((a, b) => b.s - a.s).map(g => `<div class="g" data-id="${g.id}"><span class="yr">${g.s}</span>${U.logoImg(g.oid, "")}
      <div><b>${score(g)}</b> ${U.vsAt(g)} ${U.esc(g.opp)}<div class="small muted">${U.date(g.d, { month: "short", day: "numeric" })}${g.note ? " · " + U.esc(g.note) : ""}</div></div></div>`).join("")
      : '<div class="empty">The Dawgs rarely play this time of year. Check back in the fall!</div>');
    U.$$("#otd [data-id]").forEach(el => el.onclick = () => U.openGame(el.dataset.id));
    U.$$("#otd img").forEach(i => { i.style.width = "34px"; i.style.height = "34px"; });
  }

  function longest(gs) {
    let best = { n: 0 }, cur = { n: 0 };
    gs.forEach(g => {
      if (U.res(g) === "W") { cur = cur.n ? { n: cur.n + 1, from: cur.from, to: g } : { n: 1, from: g, to: g }; if (cur.n > best.n) best = { ...cur }; }
      else cur = { n: 0 };
    });
    return best;
  }

  function streaks(G) {
    const all = longest(G), home = longest(G.filter(g => g.v === "sanford")), sec = longest(G.filter(g => g.conf && !g.post));
    const last = G.at(-1), r = U.res(last); let n = 0;
    for (let i = G.length - 1; i >= 0 && U.res(G[i]) === r; i--) n++;
    const reg = longest(G.filter(g => !g.post));
    const row = (label, s, extra = "") => `<div class="kpi" style="padding:8px 0;border-bottom:1px solid var(--line)"><div class="label">${label}</div>
      <div style="display:flex;align-items:baseline;gap:10px"><span class="value" style="font-size:1.6rem">${s.n}</span>
      <span class="small muted">${s.from ? `${U.date(s.from.d)} → ${U.date(s.to.d)}` : ""}${extra}</span></div></div>`;
    $("#streaks").innerHTML = `<div class="kpi" style="padding:0 0 8px;border-bottom:1px solid var(--line)"><div class="label">Current streak</div>
      <div class="value"><span class="${r}">${r}${n}</span></div><div class="foot">through ${U.date(last.d)} ${U.vsAt(last)} ${U.esc(last.opp)}</div></div>` +
      row("Longest win streak", all) + row("Longest regular-season win streak", reg) + row("Longest home win streak", home, " at Sanford") + row("Longest SEC regular-season win streak", sec);
  }

  function scorigami(G) {
    const maxF = Math.max(...G.map(g => g.pf)), maxA = Math.max(...G.map(g => g.pa));
    const cell = new Map(); G.forEach(g => { const k = g.pf + "-" + g.pa; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(g); });
    const maxC = Math.max(...[...cell.values()].map(v => v.length));
    const cols = maxA + 1;
    let html = `<div style="display:grid;grid-template-columns:28px 1fr;gap:4px;align-items:start">
      <div></div><div class="small muted" style="display:flex;justify-content:space-between"><span>Opponent 0</span><span>${maxA} →</span></div>
      <div class="small muted" style="writing-mode:vertical-rl;transform:rotate(180deg);text-align:right">Georgia 0 … ${maxF} ↓</div>
      <div class="gami" id="gami" style="grid-template-columns:repeat(${cols},1fr)">`;
    for (let f = 0; f <= maxF; f++) for (let a = 0; a <= maxA; a++) {
      const k = f + "-" + a, gs = cell.get(k);
      if (gs) {
        const t = Math.log(1 + gs.length) / Math.log(1 + maxC);
        const base = f > a ? "229,52,79" : f < a ? "91,141,239" : "201,162,39";
        html += `<i class="h" data-k="${k}" style="background:rgba(${base},${0.35 + 0.65 * t})"></i>`;
      } else html += `<i${f === a ? ' style="background:var(--surface-2)"' : ""}></i>`;
    }
    html += "</div></div>";
    $("#scorigami").innerHTML = html;
    const grid = $("#gami");
    U.bindTip(grid, e => { const k = e.target.dataset?.k; if (!k) return null; const gs = cell.get(k);
      return `<b>${k.replace("-", "–")} · ${gs.length} time${gs.length > 1 ? "s" : ""}</b>${gs.slice(-6).map(g => `${g.s} ${U.vsAt(g)} ${U.esc(g.opp)}`).join("<br>")}${gs.length > 6 ? "<br>…" : ""}`; });
    grid.onclick = e => { const k = e.target.dataset?.k; if (k) U.openGame(cell.get(k).at(-1).id); };
    const once = [...cell.values()].filter(v => v.length === 1).length;
    const common = [...cell.entries()].sort((a, b) => b[1].length - a[1].length)[0];
    $("#gami-note").innerHTML = `${cell.size} different final scores in ${G.length} games — ${once} of them happened exactly once. Most common: <b>${common[0].replace("-", "–")}</b> (${common[1].length}×). Red = win, blue = loss, gold = tie; darker = more often.`;
  }

  function leaderboards(G) {
    const put = (sel, list, right) => { $(sel).innerHTML = list.map(g => li(g, right(g))).join(""); };
    put("#rec-big", G.slice().sort((a, b) => (b.pf - b.pa) - (a.pf - a.pa)).slice(0, 7), g => `+${g.pf - g.pa} <span class="small muted">${g.pf}-${g.pa}</span>`);
    put("#rec-upset", G.filter(g => U.res(g) === "W" && g.elo && g.eloO).sort((a, b) => (b.eloO - b.elo) - (a.eloO - a.elo)).slice(0, 7),
      g => `<span class="small muted">Elo gap</span> ${g.eloO - g.elo > 0 ? "+" : ""}${g.eloO - g.elo}`);
    put("#rec-excite", G.filter(g => g.ex != null).sort((a, b) => b.ex - a.ex).slice(0, 7), g => `${g.ex.toFixed(1)} <span class="small muted">${score(g)}</span>`);
    put("#rec-crowd", G.filter(g => g.att).sort((a, b) => b.att - a.att).slice(0, 7), g => U.fmt(g.att));
    put("#rec-loss", G.filter(g => U.res(g) === "L" && g.pa - g.pf <= 3).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 7), g => score(g));
    $("#rec-loss").closest(".card").querySelector("h3").innerHTML = "💔 Heartbreakers <span class=\"tag\">lost by 3 or fewer</span>";
    U.$$("#panel-records .list li").forEach(el => el.onclick = () => U.openGame(el.dataset.id));

    // day / month
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], months = ["Aug", "Sep", "Oct", "Nov", "Dec", "Jan"];
    const dow = d => new Date(d + "T12:00:00").getDay(), mon = d => new Date(d + "T12:00:00").toLocaleString("en-US", { month: "short" });
    const tbl = (keys, fn, label) => `<table class="linescore" style="margin-bottom:12px"><thead><tr><th>${label}</th>${keys.map(k => `<th>${k}</th>`).join("")}</tr></thead><tbody>
      <tr><td>W-L</td>${keys.map(k => { const r = U.record(G.filter(g => fn(g) === k)); return `<td class="small">${r.w + r.l + r.t ? U.recStr(r) : "–"}</td>`; }).join("")}</tr>
      <tr><td>Win %</td>${keys.map(k => { const r = U.record(G.filter(g => fn(g) === k)); return `<td class="small">${r.w + r.l + r.t ? Math.round(U.pct(r.w, r.l, r.t) * 100) + "%" : "–"}</td>`; }).join("")}</tr></tbody></table>`;
    $("#rec-cal").innerHTML = tbl(days.filter(d => G.some(g => days[dow(g.d)] === d)), g => days[dow(g.d)], "Day") + tbl(months, g => mon(g.d), "Month");
  }

  Rc.render = function () {
    const G = U.data.games;
    onThisDay(G); streaks(G); scorigami(G); leaderboards(G);
  };
})(window.UGA);
