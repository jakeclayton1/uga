/* Seasons tab (1980 → now) and the shared game-detail modal. */
(function (U) {
  const S = U.season = {};
  const $ = U.$;
  let current = null;

  const venueName = g => g.venueName || U.data.venues[g.v]?.[0] || "";
  const venueCity = g => U.data.venues[g.v]?.[1] || "";

  function oppCell(g) {
    const badge = g.note ? `<span class="badge ${U.isNatTitleGame(g) && U.res(g) === "W" ? "title" : ""}">${U.esc(g.note.replace(/ pres.*| PRESENTED.*/i, "").slice(0, 38))}</span>` : "";
    return `${U.logoImg(g.oid)}${U.vsAt(g)} ${g.oppRank ? `<small class="muted">#${g.oppRank}</small> ` : ""}${U.esc(g.opp)}${badge}`;
  }

  S.render = async function (year) {
    current = year;
    $("#season-select").value = year;
    const coach = U.coachForSeason(year);
    $("#season-coach").textContent = "Head coach: " + coach.name;
    let games, upcoming = [];
    if (year > U.data.lastBundled) {
      $("#season-games").innerHTML = '<tr><td colspan="10"><div class="skeleton"></div><div class="skeleton"></div></td></tr>';
      const evs = U.data.espnSeasons[year] || await U.data.fetchSeason(year);
      if (current !== year) return;
      const all = evs.map(e => ({ g: U.normEspn(e, year), e })).filter(x => x.g);
      games = all.filter(x => x.g.completed).map(x => x.g);
      upcoming = all.filter(x => !x.g.completed);
      S._events = Object.fromEntries(all.map(x => [x.g.id, x]));
    } else games = U.data.bySeason(year);

    const r = U.record(games), conf = U.record(games.filter(g => g.conf));
    const pf = games.reduce((a, g) => a + g.pf, 0), pa = games.reduce((a, g) => a + g.pa, 0);
    const t = U.titles(games);
    const bowl = games.find(U.isBowl);
    $("#season-badges").innerHTML = (t.nat.length ? '<span class="badge title">🏆 National Champions</span>' : "") + (t.sec.length ? '<span class="badge title">SEC Champions</span>' : "");
    const kpi = (label, value, foot = "") => `<div class="card kpi"><div class="label">${label}</div><div class="value">${value}</div><div class="foot">${foot}</div></div>`;
    $("#season-kpis").innerHTML = [
      kpi("Overall", games.length ? U.recStr(r) : "—", games.length ? U.pctStr(U.pct(r.w, r.l, r.t)) + " win rate" : "No games played yet"),
      kpi("SEC", conf.w + conf.l + conf.t ? U.recStr(conf) : "—", "conference games"),
      kpi("Points / game", games.length ? (pf / games.length).toFixed(1) : "—", games.length ? `allowed ${(pa / games.length).toFixed(1)} · diff ${pf - pa > 0 ? "+" : ""}${pf - pa}` : ""),
      kpi("Postseason", bowl ? `<span class="${U.res(bowl)}">${U.res(bowl)}</span> ${bowl.pf}-${bowl.pa}` : "—", bowl ? U.esc((bowl.note || "Bowl") + " vs " + bowl.opp).slice(0, 60) : (year >= U.CURRENT_SEASON ? "TBD" : "no bowl")),
    ].join("");

    // charts
    U.charts.margins($("#season-margin"), {
      data: games.map(g => ({ label: (g.oid && U.data.homes[g.oid]?.[0]?.slice(0, 4)) || g.opp.slice(0, 4), value: g.pf - g.pa,
        tip: `<b>${U.date(g.d)} · ${U.vsAt(g)} ${U.esc(g.opp)}</b>${U.res(g)} ${g.pf}-${g.pa}`, onClick: () => U.openGame(g.id) })),
    });
    const eloGames = games.filter(g => g.elo);
    const eloCard = $("#season-elo").closest(".card").querySelector("h3");
    if (eloGames.length) {
      eloCard.innerHTML = 'Elo rating through the season <span class="tag">team strength</span>';
      const pts = eloGames.map((g, i) => ({ x: i, y: g.elo, g }));
      pts.push({ x: eloGames.length, y: eloGames.at(-1).eloEnd || eloGames.at(-1).elo, g: null });
      U.charts.lines($("#season-elo"), {
        height: 230, series: [{ name: "Elo", color: "var(--win)", pts, dots: true }],
        xTicks: eloGames.map((g, i) => ({ v: i, label: g.opp.slice(0, 4) })),
        tip: p => p.g ? `<b>Before ${U.esc(p.g.opp)}: ${p.y}</b>${U.esc(p.g.opp)} Elo ${p.g.eloO || "?"} · result ${U.res(p.g)} ${p.g.pf}-${p.g.pa}` : `<b>Season end: ${p.y}</b>`,
        onClick: p => p.g && U.openGame(p.g.id),
      });
    } else {
      eloCard.innerHTML = 'Running point differential <span class="tag">live season</span>';
      let run = 0; const pts = games.map((g, i) => ({ x: i, y: (run += g.pf - g.pa), g }));
      U.charts.lines($("#season-elo"), {
        height: 230, ref: 0, series: [{ name: "Diff", color: "var(--win)", pts, dots: true, area: true }], areaBase: 0,
        xTicks: games.map((g, i) => ({ v: i, label: g.opp.slice(0, 4) })),
        tip: p => `<b>${p.y > 0 ? "+" : ""}${p.y} after ${U.esc(p.g.opp)}</b>${U.res(p.g)} ${p.g.pf}-${p.g.pa}`, onClick: p => U.openGame(p.g.id),
      });
    }

    // table
    const espn = year > U.data.lastBundled;
    $("#th-extra1").textContent = espn ? "UGA spread" : "Crowd";
    $("#th-extra2").textContent = espn ? "ATS" : "Venue";
    const maxM = Math.max(14, ...games.map(g => Math.abs(g.pf - g.pa)));
    const rows = games.map(g => {
      const m = g.pf - g.pa, q = i => g.lsU?.[i] != null ? `${g.lsU[i]}-${g.lsO?.[i] ?? ""}` : "";
      const bar = `<span class="mbar" style="width:${Math.abs(m) / maxM * 70}px;background:${m > 0 ? "var(--win)" : m < 0 ? "var(--loss)" : "var(--tie)"}"></span> <span class="small muted">${m > 0 ? "+" : ""}${m}</span>`;
      const ex = espn ? `<td data-spread="${g.id}">…</td><td data-ats="${g.id}">…</td>` : `<td class="num">${U.fmt(g.att)}</td><td class="small muted">${U.esc(venueName(g))}</td>`;
      return `<tr data-id="${g.id}"><td>${U.date(g.d, { month: "short", day: "numeric" })}</td><td>${oppCell(g)}</td>
        <td><span class="${U.res(g)}">${U.res(g)}</span> ${g.pf}–${g.pa}</td><td class="num">${q(0)}</td><td class="num">${q(1)}</td><td class="num">${q(2)}</td><td class="num">${q(3)}</td>
        <td>${bar}</td>${ex}</tr>`;
    });
    upcoming.forEach(({ g, e }) => {
      const when = new Date(e.date).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
      rows.push(`<tr data-id="${g.id}"><td>${U.date(g.d, { month: "short", day: "numeric" })}</td><td>${oppCell(g)}</td>
        <td class="muted">${g.state === "in" ? '<span class="live-dot"></span>' + U.esc(g.statusText) : when}</td><td colspan="5"></td>
        ${espn ? `<td data-spread="${g.id}">…</td><td data-ats="${g.id}">–</td>` : "<td></td><td></td>"}</tr>`);
    });
    $("#season-games").innerHTML = rows.join("") || '<tr><td colspan="10" class="empty">No games found for this season.</td></tr>';
    U.$$("#season-games tr[data-id]").forEach(tr => tr.onclick = () => U.openGame(tr.dataset.id));
    if (espn) loadSpreads(Object.values(S._events));
  };

  // Betting line from each game's ESPN summary ("pickcenter"), and ATS result
  const spreadCache = {};
  function loadSpreads(list) {
    list.forEach(({ g, e }) => {
      const cell = $(`[data-spread="${g.id}"]`), ats = $(`[data-ats="${g.id}"]`);
      const p = spreadCache[g.id] || (spreadCache[g.id] = U.getJSON(`${U.ESPN}/summary?event=${g.id}`).catch(() => null));
      p.then(d => {
        if (!cell?.isConnected) return;
        const odds = (d?.pickcenter || []).find(o => o.spread != null || o.details);
        if (!odds) { cell.textContent = "–"; if (ats) ats.textContent = "–"; return; }
        const c = e.competitions[0], us = c.competitors.find(x => x.id === U.TEAM_ID);
        const size = Math.abs(Number(odds.spread) || 0);
        const ugaSide = us.homeAway === "home" ? odds.homeTeamOdds : odds.awayTeamOdds;
        const oppSide = us.homeAway === "home" ? odds.awayTeamOdds : odds.homeTeamOdds;
        const ugaFav = (ugaSide?.favorite != null || oppSide?.favorite != null) ? !!ugaSide?.favorite : /^(UGA|GA)\b/i.test(odds.details || "");
        const line = size === 0 ? 0 : ugaFav ? -size : size;
        cell.textContent = line === 0 ? "PK" : (line > 0 ? "+" : "") + line;
        if (!g.completed) { ats.textContent = "–"; return; }
        const v = g.pf - g.pa + line;
        ats.innerHTML = v > 0 ? '<span class="cover">Covered</span>' : v < 0 ? '<span class="nocover">Didn\'t cover</span>' : "Push";
      });
    });
  }

  /* ================= Game modal ================= */
  U.openGame = async function (id) {
    const dlg = $("#game-modal");
    let g = U.data.findGame(id) || S._events?.[id]?.g;
    if (!g) return;
    const head = `${U.logoImg(U.TEAM_ID, "")}<div><div class="small muted">${U.date(g.d, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</div>
      <h3 id="modal-title" style="margin:2px 0">Georgia ${g.completed === false ? "" : `<span class="${U.res(g)}">${g.pf}</span>`} ${U.vsAt(g)} ${U.esc(g.opp)} ${g.completed === false ? "" : `<span>${g.pa}</span>`}</h3>
      <div class="small muted">${U.esc(g.note || (g.post ? "Postseason" : g.wk ? "Week " + g.wk : "Regular season"))} · ${U.esc(venueName(g))}${venueCity(g) ? ", " + U.esc(venueCity(g)) : ""}</div></div>
      ${U.logoImg(g.oid, "")}<button class="icon-btn close" aria-label="Close">✕</button>`;
    $("#modal-head").innerHTML = head.replaceAll('<img class=""', '<img style="width:48px;height:48px"');
    $("#modal-head .close").onclick = () => dlg.close();
    $("#modal-body").innerHTML = bundledBody(g);
    $("#modal-body").dataset.id = g.id;
    if (!dlg.open) dlg.showModal();
    if (g.espn || g.s >= 2004) {
      // ESPN has box scores for modern games: enrich with leaders and scoring plays
      try {
        const sum = await U.getJSON(`${U.ESPN}/summary?event=${g.id}`);
        if ($("#modal-body").dataset.id === g.id) {
          const series = $("#modal-series");
          series ? series.insertAdjacentHTML("beforebegin", espnBody(sum, g)) : $("#modal-body").insertAdjacentHTML("beforeend", espnBody(sum, g));
        }
      } catch {}
    }
  };
  $("#game-modal")?.addEventListener("click", e => { if (e.target.id === "game-modal") e.target.close(); });

  function bundledBody(g) {
    const parts = [];
    if (g.lsU) {
      const n = Math.max(g.lsU.length, g.lsO?.length || 0);
      const hd = [...Array(n)].map((_, i) => `<th>${i < 4 ? "Q" + (i + 1) : "OT" + (i > 4 ? i - 3 : "")}</th>`).join("");
      parts.push(`<table class="linescore"><thead><tr><th></th>${hd}<th>Final</th></tr></thead><tbody>
        <tr><td>${U.logoImg(U.TEAM_ID)}Georgia</td>${g.lsU.map(v => `<td>${v}</td>`).join("")}<td><b>${g.pf}</b></td></tr>
        <tr><td>${U.logoImg(g.oid)}${U.esc(g.opp)}</td>${(g.lsO || []).map(v => `<td>${v}</td>`).join("")}<td><b>${g.pa}</b></td></tr></tbody></table>`);
    }
    const facts = [];
    const coach = U.coachOf(g); if (coach) facts.push(["Head coach", coach.name]);
    facts.push(["Site", U.siteLbl(g)]);
    if (g.att) facts.push(["Attendance", U.fmt(g.att)]);
    if (g.k && g.k !== "00:00") facts.push(["Kickoff (ET)", g.k]);
    if (g.elo) facts.push(["Pregame Elo", `UGA ${g.elo} · ${U.esc(g.opp)} ${g.eloO ?? "?"}`]);
    if (g.wp != null) facts.push(["Postgame win expectancy", (g.wp * 100).toFixed(1) + "% <span class='small muted'>(how often UGA wins with this box score)</span>"]);
    if (g.ex != null) facts.push(["Excitement index", g.ex.toFixed(1) + " / 10"]);
    parts.push(`<div class="grid g2" style="margin-top:14px;gap:6px 16px">${facts.map(([k, v]) => `<div><div class="small muted">${k}</div><div>${v}</div></div>`).join("")}</div>`);
    if (g.bU && g.bO) {
      const rows = [["Total yards", "yds"], ["Rushing", "rush"], ["Passing", "pass"], ["First downs", "fd"], ["Turnovers", "to"], ["3rd down", "third"], ["Comp-Att", "ca"], ["Possession", "top"], ["Sacks", "sacks"]];
      parts.push(`<h4 style="margin:18px 0 6px">Team stats</h4><table class="linescore"><thead><tr><th></th><th>Georgia</th><th>${U.esc(g.opp)}</th></tr></thead><tbody>
        ${rows.filter(([, k]) => g.bU[k] != null).map(([l, k]) => `<tr><td>${l}</td><td>${g.bU[k]}</td><td>${g.bO[k] ?? ""}</td></tr>`).join("")}</tbody></table>`);
    }
    const prev = U.data.games.filter(x => x.oid === g.oid);
    if (prev.length > 1) {
      const r = U.record(prev);
      parts.push(`<div id="modal-series"><h4 style="margin:18px 0 6px">Series since 1980: ${U.recStr(r)}</h4><div class="strip">${prev.map(x => `<i class="${U.res(x)}" title="${x.s}: ${U.res(x)} ${x.pf}-${x.pa}" style="${x.id === g.id ? "outline:2px solid var(--text);outline-offset:1px" : ""}"></i>`).join("")}</div></div>`);
    }
    return parts.join("");
  }

  function espnBody(sum, g) {
    const parts = [];
    if (!g.bU && sum?.boxscore?.teams?.length === 2) {
      const [a, b] = [sum.boxscore.teams.find(t => t.team.id === U.TEAM_ID), sum.boxscore.teams.find(t => t.team.id !== U.TEAM_ID)];
      if (a && b) parts.push(`<h4 style="margin:18px 0 6px">Team stats</h4><table class="linescore"><thead><tr><th></th><th>Georgia</th><th>${U.esc(b.team.abbreviation)}</th></tr></thead><tbody>
        ${a.statistics.slice(0, 14).map(s => `<tr><td>${U.esc(s.label)}</td><td>${U.esc(s.displayValue)}</td><td>${U.esc(b.statistics.find(x => x.name === s.name)?.displayValue ?? "")}</td></tr>`).join("")}</tbody></table>`);
    }
    const L = sum?.leaders?.find(t => t.team?.id === U.TEAM_ID);
    if (L?.leaders?.length) parts.push(`<h4 style="margin:18px 0 6px">Georgia leaders</h4><div class="leaders">${L.leaders.slice(0, 3).map(c => {
      const p = c.leaders?.[0]; return p ? `<div class="leader">${p.athlete?.headshot?.href ? `<img src="${p.athlete.headshot.href}" alt="">` : ""}<div><div class="cat">${U.esc(c.displayName)}</div><b>${U.esc(p.athlete?.displayName)}</b><div class="small muted">${U.esc(p.displayValue)}</div></div></div>` : "";
    }).join("")}</div>`);
    if (sum?.scoringPlays?.length) parts.push(`<h4 style="margin:18px 0 6px">Scoring summary</h4><ul class="timeline">${sum.scoringPlays.map(p =>
      `<li>${p.team?.logo ? `<img src="${p.team.logo}" alt="">` : ""}<div><b>Q${p.period?.number} ${U.esc(p.clock?.displayValue || "")}</b> <span class="small muted">${U.esc(p.text)}</span></div><span class="sc">${p.awayScore}-${p.homeScore}</span></li>`).join("")}</ul>`);
    if (!g.lsU && sum?.header?.competitions?.[0]) {
      const cs = sum.header.competitions[0].competitors, us = cs.find(c => c.id === U.TEAM_ID), th = cs.find(c => c.id !== U.TEAM_ID);
      if (us?.linescores?.length) parts.unshift(`<table class="linescore"><thead><tr><th></th>${us.linescores.map((_, i) => `<th>${i < 4 ? "Q" + (i + 1) : "OT"}</th>`).join("")}<th>Final</th></tr></thead><tbody>
        <tr><td>Georgia</td>${us.linescores.map(l => `<td>${l.displayValue}</td>`).join("")}<td><b>${us.score}</b></td></tr>
        <tr><td>${U.esc(th.team.abbreviation)}</td>${(th.linescores || []).map(l => `<td>${l.displayValue}</td>`).join("")}<td><b>${th.score}</b></td></tr></tbody></table>`);
    }
    return parts.join("");
  }

  S.init = function () {
    const sel = $("#season-select");
    sel.innerHTML = U.data.seasonsList().map(y => `<option value="${y}">${y} season</option>`).join("");
    sel.onchange = () => S.render(+sel.value);
    const step = d => { const y = U.clamp(current + d, U.FIRST_SEASON, U.CURRENT_SEASON); if (y !== current) S.render(y); };
    $("#season-prev").onclick = () => step(-1);
    $("#season-next").onclick = () => step(1);
    current = U.CURRENT_SEASON;
  };
  S.rerender = () => S.render(current);
})(window.UGA);
