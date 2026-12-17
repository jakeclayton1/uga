/* History tab: 1980 → now trends, coaches, eras. */
(function (U) {
  const Hx = U.history = {};
  const $ = U.$;

  const bySeason = () => {
    const m = new Map();
    U.data.games.forEach(g => { if (!m.has(g.s)) m.set(g.s, []); m.get(g.s).push(g); });
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  };
  const eraBands = () => U.COACHES.filter(c => c.to >= U.FIRST_SEASON).map(c => ({
    from: Math.max(c.from, U.FIRST_SEASON), to: Math.min(c.to, U.data.loadedThrough || U.CURRENT_SEASON), label: c.short }));

  Hx.render = function () {
    const G = U.data.games, rec = U.record(G), t = U.titles(G);
    const bowls = G.filter(U.isBowl), br = U.record(bowls);
    const home = G.filter(g => g.v === "sanford"), hr = U.record(home);
    const top = G.filter(g => g.oppRank || (g.eloO && g.eloO >= 1800));
    const kpi = (label, value, foot) => `<div class="card kpi"><div class="label">${label}</div><div class="value">${value}</div><div class="foot">${foot}</div></div>`;
    $("#hist-kpis").innerHTML = [
      kpi("Record since 1980", U.recStr(rec), `${U.pctStr(U.pct(rec.w, rec.l, rec.t))} · ${G.length} games`),
      kpi("National titles", t.nat.length, t.nat.join(" · ")),
      kpi("SEC titles", t.sec.length, t.sec.join(" · ")),
      kpi("Bowl / playoff games", U.recStr(br), "excludes SEC title games"),
      kpi("Between the hedges", U.recStr(hr), `${U.pctStr(U.pct(hr.w, hr.l, hr.t))} at Sanford Stadium`),
      kpi("Points scored", U.fmt(G.reduce((a, g) => a + g.pf, 0)), `vs ${U.fmt(G.reduce((a, g) => a + g.pa, 0))} allowed`),
    ].join("");

    const seasons = bySeason();
    U.charts.updown($("#wins-chart"), {
      height: 280, bands: eraBands(),
      data: seasons.map(([s, gs]) => {
        const r = U.record(gs), tt = U.titles(gs);
        return { x: s, up: r.w, down: r.l, mark: tt.nat.length > 0,
          tip: `<b>${s}: ${U.recStr(r)}</b>${U.coachForSeason(s).name}${tt.nat.length ? "<br>🏆 National champions" : ""}${tt.sec.length ? "<br>SEC champions" : ""}<br><span class="muted">Click to open season</span>` };
      }),
      onClick: d => { U.showTab("season"); U.season.render(d.x); },
    });

    const eloG = G.filter(g => g.elo);
    U.charts.lines($("#elo-chart"), {
      height: 260, bands: eraBands().map(b => ({ ...b, from: eloG.findIndex(g => g.s >= b.from), to: eloG.findLastIndex(g => g.s <= b.to) })).filter(b => b.from >= 0 && b.to >= b.from),
      series: [{ name: "Elo", color: "var(--win)", pts: eloG.map((g, i) => ({ x: i, y: g.elo, g })), width: 1.5 }],
      xTicks: [...new Set(eloG.map(g => g.s))].filter(s => s % 5 === 0).map(s => ({ v: eloG.findIndex(g => g.s === s), label: s })),
      tip: p => `<b>${p.y} before ${U.esc(p.g.opp)}</b>${U.date(p.g.d)} · ${U.res(p.g)} ${p.g.pf}-${p.g.pa}`,
      onClick: p => U.openGame(p.g.id),
    });

    // coaches
    $("#coaches").innerHTML = U.COACHES.map(c => {
      const gs = G.filter(g => U.coachOf(g)?.name === c.name);
      if (!gs.length) return "";
      const r = U.record(gs), tt = U.titles(gs), p = U.pct(r.w, r.l, r.t);
      const vs = name => { const x = U.record(gs.filter(g => g.opp === name)); return x.w + x.l + x.t ? `${name.slice(0, 3).toUpperCase()} ${U.recStr(x)}` : ""; };
      const top10 = U.record(gs.filter(g => g.eloO >= 1850 || (g.oppRank && g.oppRank <= 10)));
      return `<div class="card coach"><div class="yrs">${Math.max(c.from, 1980)}–${c.to > 3000 ? "present" : c.to}${c.from < 1980 ? ` <span class="small">(since 1980; hired ${c.from})</span>` : ""}</div>
        <h3 style="margin:2px 0 0">${c.name}</h3><div class="rec">${U.recStr(r)}</div>
        <div class="bar"><i style="width:${p * 100}%"></i></div>
        <div class="small muted" style="margin-top:8px">${U.pctStr(p)} · ${tt.nat.length ? "🏆×" + tt.nat.length + " · " : ""}SEC titles ${tt.sec.length}<br>
        vs elite opponents ${U.recStr(top10)} · ${["Florida", "Auburn", "Georgia Tech"].map(vs).filter(Boolean).join(" · ")}</div></div>`;
    }).join("");

    // points per game by season
    U.charts.lines($("#ppg-chart"), {
      height: 240, bands: eraBands(), yMin: 0,
      series: [
        { name: "Scored", color: "var(--win)", pts: seasons.map(([s, gs]) => ({ x: s, y: gs.reduce((a, g) => a + g.pf, 0) / gs.length, s, gs })) },
        { name: "Allowed", color: "var(--loss)", pts: seasons.map(([s, gs]) => ({ x: s, y: gs.reduce((a, g) => a + g.pa, 0) / gs.length })) },
      ],
      xTicks: seasons.map(([s]) => s).filter(s => s % 5 === 0).map(s => ({ v: s, label: s })),
      tip: p => { const pa = p.gs.reduce((a, g) => a + g.pa, 0) / p.gs.length; return `<b>${p.s}</b>Scored ${p.y.toFixed(1)} · allowed ${pa.toFixed(1)} per game`; },
    });

    // average points by quarter per coach
    const coachesQ = U.COACHES.map(c => {
      const gs = G.filter(g => U.coachForSeason(g.s) === c && g.lsU?.length >= 4);
      return gs.length ? { c, gs } : null;
    }).filter(Boolean);
    U.charts.grouped($("#qtr-chart"), {
      height: 240, series: coachesQ.map(x => ({ name: x.c.short, color: x.c.color })),
      groups: ["Q1", "Q2", "Q3", "Q4"].map((q, qi) => ({ label: q, values: coachesQ.map(x => x.gs.reduce((a, g) => a + (g.lsU[qi] || 0), 0) / x.gs.length) })),
    });
    $("#qtr-chart").insertAdjacentHTML("beforeend", `<div class="legend">${coachesQ.map(x => `<span><i style="background:${x.c.color}"></i>${x.c.short}</span>`).join("")}<span class="muted">quarter scores available from 2001</span></div>`);

    // advanced efficiency
    const adv = Object.entries(U.data.seasonStats).filter(([, v]) => v.offPPA != null).map(([s, v]) => ({ s: +s, ...v }));
    U.charts.lines($("#ppa-chart"), {
      height: 240, ref: 0,
      series: [
        { name: "Offense", color: "var(--win)", dots: true, pts: adv.map(a => ({ x: a.s, y: a.offPPA, a })) },
        { name: "Defense", color: "var(--loss)", dots: true, pts: adv.map(a => ({ x: a.s, y: a.defPPA })) },
      ],
      xTicks: adv.filter(a => a.s % 3 === 0).map(a => ({ v: a.s, label: a.s })),
      tip: p => `<b>${p.a.s}</b>Offense ${p.a.offPPA.toFixed(3)} EPA/play (${(p.a.offSR * 100).toFixed(0)}% success)<br>Defense ${p.a.defPPA.toFixed(3)} EPA/play allowed (${(p.a.defSR * 100).toFixed(0)}% success)`,
    });

    // attendance at Sanford
    const att = seasons.map(([s, gs]) => { const h = gs.filter(g => g.v === "sanford" && g.att); return h.length ? { x: s, y: h.reduce((a, g) => a + g.att, 0) / h.length, n: h.length } : null; }).filter(Boolean);
    U.charts.lines($("#att-chart"), {
      height: 240, series: [{ name: "Attendance", color: "var(--win)", pts: att, area: true }],
      yFmt: v => (v / 1000).toFixed(0) + "k",
      xTicks: att.filter(a => a.x % 5 === 0).map(a => ({ v: a.x, label: a.x })),
      tip: p => `<b>${p.x}: ${U.fmt(Math.round(p.y))}</b>average over ${p.n} home games`,
    });
  };
})(window.UGA);
