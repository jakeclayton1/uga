/* Data layer: bundled 1980-2024 history + live ESPN seasons merged into one list. */
(function (U) {
  const H = window.UGA_HISTORY || { games: [], venues: {}, venueIds: {}, homes: {}, opps: {}, seasons: {}, last: 2024 };
  const now = new Date();
  const SEC = new Set(H.sec || []);
  // A college season runs Aug-Jan; Jan-Jul belongs to the previous season.
  U.CURRENT_SEASON = now.getMonth() < 7 ? now.getFullYear() - 1 : now.getFullYear();
  U.FIRST_SEASON = 1980;

  const data = U.data = {
    games: H.games.slice(),          // completed games, all seasons, oldest first
    venues: { ...H.venues },          // key -> [name, city, lat, lon]
    seasonStats: H.seasons,
    opps: H.opps,
    homes: H.homes,                   // ESPN team id -> [school, stadium, city, lat, lon]
    espnSeasons: {},                  // year -> raw ESPN events (incl. upcoming)
    lastBundled: H.last,
  };

  // ESPN schedule venues carry a name and city but usually no id: match on name first, then city
  const norm = s => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const venueByName = name => { const n = norm(name); if (n.length < 4) return null;
    return Object.keys(data.venues).find(k => { const v = norm(data.venues[k][0]); return v.includes(n) || n.includes(v); }); };
  const venueByCity = city => Object.keys(data.venues).filter(k => data.venues[k][1] === city).pop();

  function venueKey(c, site, oppId) {
    const v = c.venue || {};
    if (v.id && H.venueIds[v.id]) return H.venueIds[v.id];
    if (site === "H" && (!v.fullName || /sanford/i.test(v.fullName))) return "sanford";
    const named = venueByName(v.fullName);
    if (named) return named;
    if (site === "A" && data.homes[oppId]) {
      const k = "espn:" + oppId, h = data.homes[oppId];
      data.venues[k] = data.venues[k] || [v.fullName || h[1], h[2], h[3], h[4]];
      return k;
    }
    const city = v.address ? `${v.address.city}, ${v.address.state}` : null;
    return (city && venueByCity(city)) || null;
  }

  // ESPN event -> the bundled game shape (see scripts/build_history.py)
  U.normEspn = function (e, season) {
    const c = e.competitions?.[0]; if (!c) return null;
    const us = c.competitors.find(x => x.id === U.TEAM_ID), them = c.competitors.find(x => x.id !== U.TEAM_ID);
    if (!us || !them) return null;
    const site = c.neutralSite ? "N" : us.homeAway === "home" ? "H" : "A";
    const sc = x => Number(x.score?.value ?? x.score?.displayValue ?? x.score);
    const ls = x => x.linescores?.length ? x.linescores.map(l => Number(l.value ?? l.displayValue)) : undefined;
    const d = new Date(e.date);
    const local = d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const note = c.notes?.[0]?.headline || e.competitions[0].notes?.[0]?.text;
    return {
      id: e.id, s: season, post: e.seasonType?.type === 3 || c.type?.abbreviation === "POST" || undefined,
      d: local, k: d.toLocaleTimeString("en-GB", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }),
      iso: e.date, site, opp: them.team.location || them.team.shortDisplayName || them.team.displayName,
      oid: them.team.id, oconf: SEC.has(them.team.id) || /SEC/.test(note || "") ? "SEC" : undefined,
      pf: sc(us), pa: sc(them), lsU: ls(us), lsO: ls(them),
      att: c.attendance || undefined, v: venueKey(c, site, them.team.id), venueName: c.venue?.fullName,
      note, conf: c.conferenceCompetition ?? (SEC.has(them.team.id) && !/championship/i.test(note || "") && e.seasonType?.type !== 3) ?? undefined, espn: true,
      oppRank: them.curatedRank?.current < 99 ? them.curatedRank.current : undefined,
      completed: !!c.status?.type?.completed, state: c.status?.type?.state, statusText: c.status?.type?.shortDetail,
    };
  };

  async function fetchSeason(year) {
    const types = await Promise.all([2, 3].map(t =>
      U.getJSON(`${U.ESPN}/teams/${U.TEAM_ID}/schedule?season=${year}&seasontype=${t}`)
        .then(d => (d.events || []).map(e => (e.seasonType = e.seasonType || { type: t }, e))).catch(() => [])));
    const events = types.flat().sort((a, b) => new Date(a.date) - new Date(b.date));
    data.espnSeasons[year] = events;
    return events;
  }
  data.fetchSeason = fetchSeason;

  // Seasons after the bundled history come from ESPN. Resolves once merged.
  data.ready = (async () => {
    const years = [];
    for (let y = H.last + 1; y <= U.CURRENT_SEASON; y++) years.push(y);
    const results = await Promise.all(years.map(fetchSeason));
    let added = 0;
    results.forEach((evs, i) => evs.forEach(e => {
      const g = U.normEspn(e, years[i]);
      if (g && g.completed && !Number.isNaN(g.pf)) { data.games.push(g); added++; }
    }));
    data.games.sort((a, b) => a.d.localeCompare(b.d));
    data.liveAdded = added;
    data.loadedThrough = added ? Math.max(...data.games.map(g => g.s)) : H.last;
    return data;
  })();

  data.seasonsList = () => {
    const ys = []; for (let y = U.CURRENT_SEASON; y >= U.FIRST_SEASON; y--) ys.push(y); return ys;
  };
  data.bySeason = s => data.games.filter(g => g.s === s);
  data.findGame = id => data.games.find(g => g.id === String(id));
  data.oppColor = (name) => data.opps[name]?.color;
})(window.UGA);
