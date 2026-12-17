/* Game Day: live scorebug, win probability, field position, box score, alerts, rankings, ticker. */
(function (U) {
  const GD = U.gameday = {};
  const $ = U.$;
  let timer = null, lastScoreKey = null, focusId = null;
  const state = { alerts: false };

  /* ---------- team header (record, rank) ---------- */
  async function loadTeam() {
    try {
      const d = await U.getJSON(`${U.ESPN}/teams/${U.TEAM_ID}`);
      const t = d.team;
      if (t.logos?.[0]?.href) $("#logo").src = t.logos[0].href;
      $("#record").textContent = "Record: " + (t.record?.items?.[0]?.summary || "–");
      $("#standing").textContent = t.standingSummary || "";
      if (t.rank && t.rank < 99) { $("#rank-pill").textContent = "#" + t.rank; $("#rank-pill").classList.remove("hidden"); }
      return t;
    } catch { return null; } // this endpoint sends no CORS header in many browsers; the schedule fills in below
  }

  // Record, rank and conference record from the latest schedule entry (CORS-friendly endpoint)
  function headerFromSchedule(events) {
    const withRec = events.filter(e => e.competitions?.[0]?.competitors?.find(x => x.id === U.TEAM_ID)?.record?.length);
    const latest = withRec.filter(e => e.competitions[0].status?.type?.completed).at(-1) || withRec.at(-1);
    const us = latest?.competitions[0].competitors.find(x => x.id === U.TEAM_ID);
    if (us) {
      const tot = us.record.find(r => r.type === "total") || us.record[0], conf = us.record.find(r => r.type === "vsconf");
      $("#record").textContent = `${U.CURRENT_SEASON} record: ${tot.displayValue}` + (conf ? ` · SEC ${conf.displayValue}` : "");
    } else if (!GD.team) $("#record").textContent = "Live record unavailable right now.";
    const nxt = events.find(e => e.competitions?.[0]?.status?.type?.state !== "post") || events.at(-1);
    const rk = nxt?.competitions[0].competitors.find(x => x.id === U.TEAM_ID)?.curatedRank?.current;
    if (rk && rk < 99 && $("#rank-pill").classList.contains("hidden")) { $("#rank-pill").textContent = "#" + rk; $("#rank-pill").classList.remove("hidden"); }
  }

  /* ---------- pick the game to focus on ---------- */
  function pickGames(events) {
    const st = e => e.competitions?.[0]?.status?.type?.state;
    const live = events.find(e => st(e) === "in");
    const next = events.filter(e => st(e) === "pre" && new Date(e.date) > Date.now() - 6 * 3600e3)
      .sort((a, b) => new Date(a.date) - new Date(b.date))[0];
    const last = events.filter(e => st(e) === "post").sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    return { live, next, last };
  }

  const side = (comp) => {
    const c = comp.competitions[0];
    return { us: c.competitors.find(x => x.id === U.TEAM_ID), them: c.competitors.find(x => x.id !== U.TEAM_ID), c };
  };
  const teamColor = t => t?.color ? "#" + t.color : "#444";
  const nameOf = t => t?.location || t?.shortDisplayName || t?.displayName || "";

  /* ---------- hero: live scorebug / countdown / final ---------- */
  function renderScorebug(ev, sum, sit) {
    const { us, them, c } = side(ev);
    const hdr = sum?.header?.competitions?.[0];
    const hu = hdr?.competitors.find(x => x.id === U.TEAM_ID) || us, ht = hdr?.competitors.find(x => x.id !== U.TEAM_ID) || them;
    const st = hdr?.status || c.status;
    const live = st.type.state === "in";
    const score = x => x.score?.displayValue ?? x.score ?? "0";
    const rank = x => (x.curatedRank?.current || x.rank) < 99 ? `<small style="opacity:.75">#${x.curatedRank?.current || x.rank}</small> ` : "";
    const rec = x => x.record?.[0]?.summary || x.records?.[0]?.summary || "";
    const poss = sit?.possession;
    const sitHtml = live && sit ? `<div class="sb-sit">
        ${sit.downDistanceText ? `<span class="chip ${sit.isRedZone ? "redzone" : ""}">${U.esc(sit.downDistanceText)}</span>` : ""}
        ${sit.isRedZone ? '<span class="chip redzone">RED ZONE</span>' : ""}
        <span class="chip">TO: UGA ${(us.homeAway === "home" ? sit.homeTimeouts : sit.awayTimeouts) ?? "-"} · ${U.esc(ht.team.abbreviation)} ${(us.homeAway === "home" ? sit.awayTimeouts : sit.homeTimeouts) ?? "-"}</span>
      </div>` : "";
    const lastPlay = live && sit?.lastPlay?.text ? `<div class="lastplay"><b>Last play:</b> ${U.esc(sit.lastPlay.text)}</div>` : "";
    $("#gd-hero").innerHTML = `
      <div class="scorebug" style="--c1:#ba0c2f;--c2:${teamColor(ht.team)}">
        <div class="sb-top">
          <span>${live ? '<span class="live-dot"></span><b>LIVE</b>' : "<b>FINAL</b>"} · ${U.esc(st.type.detail || st.type.shortDetail)}</span>
          <span>${U.esc(c.venue?.fullName || "")}${c.broadcasts?.[0]?.names ? " · 📺 " + U.esc(c.broadcasts[0].names.join(", ")) : ""}</span>
        </div>
        <div class="sb-main">
          <div class="sb-team">${U.logoImg(U.TEAM_ID, "")}<div><div class="nm ${poss === U.TEAM_ID ? "poss" : ""}">${rank(us)}Georgia</div><div class="rec">${rec(hu)}</div></div></div>
          <div class="sb-score"><span>${score(hu)}</span><span class="dash">–</span><span>${score(ht)}</span></div>
          <div class="sb-team right">${U.logoImg(ht.team.id, "")}<div><div class="nm ${poss && poss !== U.TEAM_ID ? "poss" : ""}">${rank(them)}${U.esc(nameOf(ht.team))}</div><div class="rec">${rec(ht)}</div></div></div>
        </div>
        ${linescoreTable(hu, ht)}
        ${sitHtml}${lastPlay}
      </div>`;
  }

  function linescoreTable(hu, ht) {
    if (!hu.linescores?.length) return "";
    const n = Math.max(hu.linescores.length, ht.linescores?.length || 0);
    const cell = (x, i) => x.linescores?.[i]?.displayValue ?? "";
    const hd = [...Array(n)].map((_, i) => `<th>${i < 4 ? i + 1 : "OT" + (i > 4 ? i - 3 : "")}</th>`).join("");
    return `<table class="linescore" style="max-width:420px;margin:6px auto 10px;color:#fff;font-size:.85rem">
      <thead><tr><th style="background:none;color:#fff"></th>${hd.replaceAll("<th>", '<th style="background:none;color:rgba(255,255,255,.7)">')}<th style="background:none;color:#fff">T</th></tr></thead>
      <tbody><tr><td>UGA</td>${[...Array(n)].map((_, i) => `<td>${cell(hu, i)}</td>`).join("")}<td><b>${hu.score}</b></td></tr>
      <tr><td>${U.esc(ht.team.abbreviation)}</td>${[...Array(n)].map((_, i) => `<td>${cell(ht, i)}</td>`).join("")}<td><b>${ht.score}</b></td></tr></tbody></table>`;
  }

  let cdTimer = null;
  function renderCountdown(ev, sum) {
    const { us, them, c } = side(ev);
    const kick = new Date(ev.date);
    const odds = (sum?.pickcenter || [])[0];
    const pred = sum?.predictor;
    let fpi = "";
    if (pred) {
      const mine = us.homeAway === "home" ? pred.homeTeam : pred.awayTeam;
      const p = Number(mine?.gameProjection);
      if (!Number.isNaN(p)) fpi = `<span class="chip">ESPN FPI: ${p.toFixed(1)}% Georgia</span>`;
    }
    const line = odds?.details ? `<span class="chip">Line: ${U.esc(odds.details)}${odds.overUnder ? " · O/U " + odds.overUnder : ""}</span>` : "";
    const tv = c.broadcasts?.[0]?.names?.length ? `<span class="chip">📺 ${U.esc(c.broadcasts[0].names.join(", "))}</span>` : "";
    const rank = x => x.curatedRank?.current < 99 ? `#${x.curatedRank.current} ` : "";
    const note = c.notes?.[0]?.headline;
    $("#gd-hero").innerHTML = `
      <div class="scorebug countdown" style="--c1:#ba0c2f;--c2:${teamColor(them.team)}">
        <div class="sb-top"><span><b>NEXT GAME</b>${note ? " · " + U.esc(note) : ""}</span><span>${U.esc(c.venue?.fullName || "")}${c.venue?.address ? ", " + U.esc(c.venue.address.city) : ""}</span></div>
        <div class="sb-main">
          <div class="sb-team">${U.logoImg(U.TEAM_ID, "")}<div><div class="nm">${rank(us)}Georgia</div><div class="rec">${us.record?.[0]?.displayValue || ""}</div></div></div>
          <div style="text-align:center;font-weight:800;opacity:.85">${c.neutralSite ? "VS" : us.homeAway === "home" ? "VS" : "AT"}</div>
          <div class="sb-team right">${U.logoImg(them.team.id, "")}<div><div class="nm">${rank(them)}${U.esc(nameOf(them.team))}</div><div class="rec">${them.record?.[0]?.displayValue || ""}</div></div></div>
        </div>
        <div style="opacity:.9">${kick.toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}${ev.timeValid === false ? " (time TBA)" : ""}</div>
        <div class="clock">
          <div><b id="cd-d">0</b><span>Days</span></div><div><b id="cd-h">00</b><span>Hours</span></div>
          <div><b id="cd-m">00</b><span>Min</span></div><div><b id="cd-s">00</b><span>Sec</span></div>
        </div>
        <div class="sb-sit" style="margin-top:12px">${line}${fpi}${tv}</div>
      </div>`;
    const pad = n => String(n).padStart(2, "0");
    clearInterval(cdTimer);
    const tick = () => {
      const left = Math.max(0, kick - Date.now()), s = Math.floor(left / 1000);
      if (!$("#cd-d")) return clearInterval(cdTimer);
      $("#cd-d").textContent = Math.floor(s / 86400); $("#cd-h").textContent = pad(Math.floor(s / 3600) % 24);
      $("#cd-m").textContent = pad(Math.floor(s / 60) % 60); $("#cd-s").textContent = pad(s % 60);
      if (!left) { clearInterval(cdTimer); schedule(5000); }
    };
    tick(); cdTimer = setInterval(tick, 1000);
  }

  function renderSeasonOver(t) {
    $("#gd-hero").innerHTML = `<div class="scorebug countdown" style="--c1:#ba0c2f;--c2:#222">
      <div class="sb-top"><span><b>OFFSEASON</b></span><span>${U.CURRENT_SEASON} season</span></div>
      <div style="font:800 2rem/1.2 Georgia,serif;margin:18px 0 6px">${t?.record?.items?.[0]?.summary ? "Final record " + U.esc(t.record.items[0].summary) : "See you in the fall"}</div>
      <div style="opacity:.85">No upcoming game on the schedule yet. Below is the recap of the most recent game.</div></div>`;
  }

  /* ---------- detail cards from an ESPN summary ---------- */
  function renderStats(sum, label) {
    const teams = sum?.boxscore?.teams;
    if (!teams?.length) { $("#team-stats").innerHTML = '<div class="empty">No box score yet.</div>'; return; }
    const us = teams.find(t => t.team.id === U.TEAM_ID), them = teams.find(t => t.team.id !== U.TEAM_ID);
    const want = ["totalYards", "netPassingYards", "rushingYards", "firstDowns", "thirdDownEff", "turnovers", "totalPenaltiesYards", "possessionTime", "yardsPerPlay"];
    const get = (t, n) => t.statistics.find(s => s.name === n);
    const val = s => { if (!s) return null; const v = s.displayValue;
      if (/:/.test(v)) { const [m, ss] = v.split(":"); return +m * 60 + +ss; }
      if (/-/.test(v)) { const [a, b] = v.split("-").map(Number); return b ? a / b : 0; }
      return parseFloat(v); };
    const rows = want.map(n => {
      const a = get(us, n), b = get(them, n); if (!a || !b) return "";
      const va = val(a) || 0, vb = val(b) || 0;
      const tot = (va + vb) || 1;
      return `<div class="statbar"><span class="lbl">${U.esc(a.label)}</span><span class="v">${U.esc(a.displayValue)}</span>
        <span class="bars"><i style="width:${va / tot * 100}%;background:var(--win)"></i><i style="width:${vb / tot * 100}%;background:var(--loss)"></i></span>
        <span class="v r">${U.esc(b.displayValue)}</span></div>`;
    }).join("");
    $("#team-stats").innerHTML = `<div class="legend" style="margin:0 0 6px"><span><i style="background:var(--win)"></i>Georgia</span><span><i style="background:var(--loss)"></i>${U.esc(them.team.abbreviation)}</span>${label ? `<span class="muted">${U.esc(label)}</span>` : ""}</div>` + rows;
  }

  function renderLeaders(sum) {
    const L = sum?.leaders;
    if (!L?.length) { $("#leaders").innerHTML = '<div class="empty">No leaders yet.</div>'; return; }
    const ours = L.find(t => t.team?.id === U.TEAM_ID) || L[0], theirs = L.find(t => t !== ours);
    const card = (cat, team) => {
      const p = cat?.leaders?.[0]; if (!p) return "";
      const head = p.athlete?.headshot?.href;
      return `<div class="leader">${head ? `<img src="${head}" alt="" loading="lazy" onerror="this.src='${U.logo(team?.team?.id)}'">` : U.logoImg(team?.team?.id, "")}
        <div><div class="cat">${U.esc(cat.displayName)} · ${U.esc(team?.team?.abbreviation || "")}</div>
        <b>${U.esc(p.athlete?.displayName || "")}</b><div class="small muted">${U.esc(p.displayValue)}</div></div></div>`;
    };
    $("#leaders").innerHTML = (ours.leaders || []).slice(0, 3).map(c => card(c, ours)).join("") +
      (theirs ? `<div class="small muted" style="margin-top:4px">${U.esc(theirs.team?.displayName || "Opponent")}</div>` + (theirs.leaders || []).slice(0, 3).map(c => card(c, theirs)).join("") : "");
  }

  function renderScoring(sum) {
    const sp = sum?.scoringPlays;
    if (!sp?.length) { $("#scoring").innerHTML = '<li class="empty">No points on the board yet.</li>'; return; }
    const hdr = sum.header.competitions[0].competitors;
    const ugaHome = hdr.find(c => c.id === U.TEAM_ID)?.homeAway === "home";
    $("#scoring").innerHTML = sp.map(p => {
      const ug = ugaHome ? p.homeScore : p.awayScore, op = ugaHome ? p.awayScore : p.homeScore;
      return `<li>${p.team?.logo ? `<img src="${p.team.logo}" alt="">` : U.logoImg(p.team?.id, "")}
        <div><b>${U.esc(p.scoringType?.displayName || p.type?.text || "")}</b> · Q${p.period?.number} ${U.esc(p.clock?.displayValue || "")}<div class="small muted">${U.esc(p.text)}</div></div>
        <span class="sc">${ug}–${op}</span></li>`;
    }).join("");
  }

  function renderWinProb(sum) {
    const wp = sum?.winprobability;
    const el = $("#wp-chart");
    if (!wp?.length) { el.innerHTML = '<div class="empty">Win probability appears once a game is underway.</div>'; $("#wp-tag").textContent = "—"; return; }
    const hdr = sum.header.competitions[0].competitors;
    const ugaHome = hdr.find(c => c.id === U.TEAM_ID)?.homeAway === "home";
    const plays = {};
    (sum.drives?.previous || []).concat(sum.drives?.current ? [sum.drives.current] : []).forEach(d => (d.plays || []).forEach(p => plays[p.id] = p));
    const pts = wp.map((w, i) => {
      const p = ugaHome ? w.homeWinPercentage : 1 - w.homeWinPercentage - (w.tiePercentage || 0);
      const play = plays[w.playId];
      return { x: i, y: p * 100, play };
    });
    const qt = []; let lastQ = 0;
    pts.forEach(p => { const q = p.play?.period?.number; if (q && q !== lastQ) { qt.push({ v: p.x, label: q <= 4 ? "Q" + q : "OT" }); lastQ = q; } });
    U.charts.lines(el, {
      height: 230, yMin: 0, yMax: 100, yPad: false, ref: 50, yTicks: [0, 25, 50, 75, 100], yFmt: t => t + "%", xTicks: qt,
      series: [{ name: "Georgia", color: "var(--win)", pts, area: true }], areaBase: 0,
      tip: p => `<b>Georgia ${p.y.toFixed(1)}%</b>${p.play ? `Q${p.play.period?.number} ${U.esc(p.play.clock?.displayValue || "")}<br>${U.esc(p.play.text || "")}` : ""}`,
    });
    $("#wp-tag").textContent = "Georgia " + pts.at(-1).y.toFixed(0) + "%";
  }

  function renderField(sum, sit, ev) {
    const { us, them } = side(ev);
    const oppName = them.team.abbreviation || "OPP";
    const opts = { leftName: "GEORGIA", rightName: oppName, rightColor: teamColor(them.team) };
    let tag = "—", info = "";
    const pt = sit?.possessionText; // e.g. "UGA 35"
    if (sit && pt) {
      const m = pt.match(/^(\S+)\s+(\d+)$/), n = m ? +m[2] : 50, sideAbbr = m?.[1];
      const ugaAbbr = (us.team.abbreviation || "UGA");
      const fromUgaGoal = !m ? 50 : sideAbbr === ugaAbbr ? n : 100 - n;
      const ugaBall = sit.possession === U.TEAM_ID;
      Object.assign(opts, { ball: fromUgaGoal, toGo: sit.distance, dir: ugaBall ? 1 : -1 });
      tag = (ugaBall ? "Georgia" : oppName) + " ball";
      info = sit.downDistanceText || "";
    }
    const cur = sum?.drives?.current;
    if (cur) info += (info ? " · " : "") + `Current drive: ${U.esc(cur.description || "")}`;
    else if (!sit) {
      const prev = sum?.drives?.previous;
      if (prev?.length) { const d = prev.at(-1); info = `Final drive: ${U.esc(d.team?.displayName || "")} — ${U.esc(d.description || "")} (${U.esc(d.displayResult || d.result || "")})`; }
    }
    U.charts.field($("#field"), opts);
    $("#field-tag").textContent = tag; $("#drive-info").innerHTML = info;
  }

  /* ---------- weather for the venue ---------- */
  async function renderWeather(ev) {
    const el = $("#weather");
    if (!ev) { el.textContent = "No upcoming game."; return; }
    const { us, them, c } = side(ev);
    const kick = new Date(ev.date), days = (kick - Date.now()) / 864e5;
    let ll = null;
    const key = U.normEspn(ev, U.CURRENT_SEASON)?.v;
    if (key && U.data.venues[key]) ll = U.data.venues[key].slice(2);
    else if (c.venue?.address?.city) {
      try {
        const g = await U.getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=1&name=${encodeURIComponent(c.venue.address.city)}&country=US`);
        if (g.results?.[0]) ll = [g.results[0].latitude, g.results[0].longitude];
      } catch {}
    }
    if (!ll) { el.textContent = "Venue location unknown."; return; }
    if (days > 15) { el.innerHTML = `Forecast opens about two weeks before kickoff (${Math.ceil(days)} days to go).`; return; }
    if (days < -0.3) { el.textContent = "Game has started."; }
    try {
      const day = kick.toISOString().slice(0, 10);
      const w = await U.getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${ll[0]}&longitude=${ll[1]}&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=UTC&start_date=${day}&end_date=${day}`);
      const hrs = w.hourly.time.map(t => new Date(t + "Z"));
      let i = hrs.findIndex(h => h >= kick); if (i < 0) i = hrs.length - 1;
      const code = w.hourly.weather_code[i];
      const em = code === 0 ? "☀️" : code <= 3 ? "⛅" : code <= 48 ? "🌫️" : code <= 67 ? "🌧️" : code <= 77 ? "🌨️" : code <= 82 ? "🌦️" : "⛈️";
      const desc = code === 0 ? "Clear" : code <= 3 ? "Partly cloudy" : code <= 48 ? "Fog" : code <= 67 ? "Rain" : code <= 77 ? "Snow" : code <= 82 ? "Showers" : "Thunderstorms";
      const dome = /dome|mercedes|lucas|sofi|at&t stadium|ford field|nrg|allegiant|caesars/i.test(c.venue?.fullName || "") || c.venue?.indoor;
      el.innerHTML = `<div class="weather"><span class="emoji">${dome ? "🏟️" : em}</span><div><div class="big">${Math.round(w.hourly.temperature_2m[i])}°F</div>
        <div>${desc} · ${w.hourly.precipitation_probability[i] ?? 0}% precip · wind ${Math.round(w.hourly.wind_speed_10m[i])} mph</div>
        ${dome ? '<div class="small muted">Indoor stadium — climate controlled. Outside forecast shown.</div>' : ""}</div></div>`;
    } catch { el.textContent = "Forecast unavailable right now."; }
  }

  /* ---------- series history vs focus opponent ---------- */
  function renderSeries(ev) {
    const el = $("#gd-series");
    if (!ev) return;
    const { them } = side(ev);
    if (+them.team.id < 0) { el.textContent = "Opponent to be determined."; return; }
    const gs = U.data.games.filter(g => g.oid === them.team.id);
    if (!gs.length) { el.innerHTML = `First meeting with ${U.esc(nameOf(them.team))} since at least 1980.`; return; }
    const r = U.record(gs), last = gs.at(-1);
    let streak = 0; const lr = U.res(last); for (let i = gs.length - 1; i >= 0 && U.res(gs[i]) === lr; i--) streak++;
    el.innerHTML = `<div class="kpi" style="padding:0"><div class="label">Since 1980 vs ${U.esc(nameOf(them.team))}</div>
      <div class="value">${U.recStr(r)}</div><div class="foot">${U.pctStr(U.pct(r.w, r.l, r.t))} · current streak: ${lr}${streak}</div></div>
      <div class="strip" style="margin-top:10px">${gs.slice(-30).map(g => `<i class="${U.res(g)}" data-id="${g.id}" title="${g.s}: ${U.res(g)} ${g.pf}-${g.pa}"></i>`).join("")}</div>
      <div class="small muted" style="margin-top:8px">Last: ${U.date(last.d)} — ${U.res(last)} ${last.pf}-${last.pa}</div>`;
    U.$$("#gd-series .strip i").forEach(i => i.onclick = () => U.openGame(i.dataset.id));
  }

  /* ---------- rankings ---------- */
  async function renderRankings() {
    try {
      const d = await U.getJSON(`${U.ESPN}/rankings`);
      const polls = d.rankings || [];
      const poll = polls.find(p => /playoff/i.test(p.name)) || polls.find(p => /AP/.test(p.name)) || polls[0];
      if (!poll) throw 0;
      $("#rank-tag").textContent = poll.name;
      $("#rankings").innerHTML = poll.ranks.map(r => {
        const mv = r.previous && r.previous !== r.current ? (r.previous > r.current ? `▲${r.previous - r.current}` : `▼${r.current - r.previous}`) : "";
        return `<li class="${r.team.id === U.TEAM_ID ? "me" : ""}"><b>${r.current}</b>${U.logoImg(r.team.id, "")}
          <span>${U.esc(r.team.location || r.team.nickname)}</span><span class="muted small">${U.esc(r.recordSummary || "")}</span><span class="mv">${mv}</span></li>`;
      }).join("");
      const me = poll.ranks.find(r => r.team.id === U.TEAM_ID);
      if (me) { $("#rank-pill").textContent = `#${me.current} ${poll.shortName || ""}`.trim(); $("#rank-pill").classList.remove("hidden"); }
    } catch { $("#rankings").innerHTML = '<li class="muted">Rankings unavailable.</li>'; }
  }

  /* ---------- SEC ticker ---------- */
  async function renderTicker() {
    try {
      const d = await U.getJSON(`${U.ESPN}/scoreboard?groups=8&limit=50`);
      const evs = d.events || [];
      if (!evs.length) return;
      const items = evs.map(e => {
        const c = e.competitions[0], [a, b] = [c.competitors.find(x => x.homeAway === "away"), c.competitors.find(x => x.homeAway === "home")];
        const st = c.status.type, pre = st.state === "pre";
        const t = x => `${U.logoImg(x.team.id, "")}<b>${U.esc(x.team.abbreviation)}</b>${pre ? "" : " " + x.score}`;
        return `<span class="tk">${st.state === "in" ? '<span class="live-dot"></span>' : ""}${t(a)} <span class="st">@</span> ${t(b)} <span class="st">${U.esc(st.shortDetail)}</span></span>`;
      }).join("");
      $("#ticker-track").innerHTML = items + items; // doubled for a seamless loop
      $("#ticker").classList.remove("hidden");
    } catch {}
  }

  /* ---------- alerts ---------- */
  function bark() {
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.28].forEach(t0 => {
        const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
        o.type = "sawtooth"; f.type = "lowpass"; f.frequency.value = 900;
        o.frequency.setValueAtTime(420, ac.currentTime + t0); o.frequency.exponentialRampToValueAtTime(140, ac.currentTime + t0 + 0.18);
        g.gain.setValueAtTime(0.0001, ac.currentTime + t0); g.gain.exponentialRampToValueAtTime(0.5, ac.currentTime + t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t0 + 0.22);
        o.connect(f).connect(g).connect(ac.destination); o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + 0.25);
      });
    } catch {}
  }
  function checkScore(ev, sum) {
    const hdr = sum?.header?.competitions?.[0]; if (!hdr) return;
    const us = hdr.competitors.find(c => c.id === U.TEAM_ID), them = hdr.competitors.find(c => c.id !== U.TEAM_ID);
    const key = `${ev.id}:${us.score}-${them.score}`;
    if (lastScoreKey && lastScoreKey !== key && lastScoreKey.startsWith(ev.id + ":")) {
      const prevUs = +lastScoreKey.split(":")[1].split("-")[0];
      const msg = (+us.score > prevUs ? "🐶 Georgia scores! " : `${them.team.abbreviation} scores. `) + `UGA ${us.score} – ${them.score} ${them.team.abbreviation}`;
      U.toast(msg);
      if (state.alerts) {
        bark();
        if ("Notification" in window && Notification.permission === "granted") new Notification("UGA score update", { body: msg, icon: U.logo(U.TEAM_ID) });
      }
    }
    lastScoreKey = key;
  }
  function initAlerts() {
    const btn = $("#notify-btn");
    state.alerts = localStorage.getItem("uga-alerts") === "1";
    const paint = () => { btn.classList.toggle("notify-on", state.alerts); btn.textContent = state.alerts ? "🔔 Score alerts on (tap to turn off)" : "🔔 Turn on score alerts"; };
    paint();
    btn.onclick = async () => {
      state.alerts = !state.alerts;
      if (state.alerts) { bark(); if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission(); }
      localStorage.setItem("uga-alerts", state.alerts ? "1" : "0"); paint();
    };
  }

  /* ---------- main refresh loop ---------- */
  async function situationFor(ev) {
    try {
      const day = new Date(ev.date).toLocaleDateString("en-CA", { timeZone: "America/New_York" }).replaceAll("-", "");
      const sb = await U.getJSON(`${U.ESPN}/scoreboard?dates=${day}&groups=80&limit=400`);
      const e = (sb.events || []).find(x => x.id === ev.id);
      return e?.competitions?.[0]?.situation || null;
    } catch { return null; }
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(refresh, ms);
    const at = new Date(Date.now() + ms);
    $("#poll-status").textContent = `Last updated ${new Date().toLocaleTimeString()} · next check ${at.toLocaleTimeString()}`;
  }

  async function refresh() {
    let events;
    try { events = await U.data.fetchSeason(U.CURRENT_SEASON); } catch { events = []; }
    if (!GD.team) headerFromSchedule(events);
    const { live, next, last } = pickGames(events);
    $("#live-dot").classList.toggle("hidden", !live);
    const focus = live || last;
    let sum = null, sit = null;
    if (focus) {
      [sum, sit] = await Promise.all([
        U.getJSON(`${U.ESPN}/summary?event=${focus.id}`).catch(() => null),
        live ? situationFor(live) : Promise.resolve(null),
      ]);
    }
    if (live) {
      renderScorebug(live, sum, sit); checkScore(live, sum);
    } else if (next) {
      const ns = await U.getJSON(`${U.ESPN}/summary?event=${next.id}`).catch(() => null);
      renderCountdown(next, ns);
    } else if (last) {
      renderSeasonOver(GD.team);
    } else {
      $("#gd-hero").innerHTML = '<div class="card empty">Couldn\'t reach ESPN for the schedule. Check your connection and refresh.</div>';
    }
    if (focus) {
      const label = live ? "" : `Last game: ${U.vsAt(U.normEspn(focus, U.CURRENT_SEASON) || { site: "H" })} ${nameOf(side(focus).them.team)}`;
      renderStats(sum, label); renderLeaders(sum); renderScoring(sum); renderWinProb(sum); renderField(sum, sit, focus);
      focusId = focus.id;
    } else {
      ["#team-stats", "#leaders"].forEach(s => $(s).innerHTML = '<div class="empty">No games played yet this season.</div>');
      $("#scoring").innerHTML = '<li class="empty">—</li>'; U.charts.field($("#field"), { leftName: "GEORGIA", rightName: "" });
    }
    renderSeries(live || next || last);
    renderWeather(live || next);
    renderTicker();
    // Poll fast when live, faster as kickoff nears, slowly otherwise
    const toKick = next ? new Date(next.date) - Date.now() : Infinity;
    schedule(live ? 15000 : toKick < 3600e3 ? 30000 : toKick < 6 * 3600e3 ? 120000 : 600000);
  }

  GD.init = async () => {
    initAlerts();
    U.charts.field($("#field"), { leftName: "GEORGIA", rightName: "" });
    GD.team = await loadTeam();
    renderRankings();
    await U.data.ready;
    await refresh();
  };
  GD.rerender = () => { if (focusId) clearTimeout(timer), refresh(); };
})(window.UGA);
