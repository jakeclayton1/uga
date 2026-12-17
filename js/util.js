/* Shared helpers. Everything hangs off window.UGA. */
window.UGA = window.UGA || {};
(function (U) {
  U.TEAM_ID = "61";
  U.ESPN = "https://site.api.espn.com/apis/site/v2/sports/football/college-football";
  U.$ = (s, r = document) => r.querySelector(s);
  U.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  U.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  U.logo = id => id ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png` : "";
  U.logoImg = (id, cls = "lg") => id ? `<img class="${cls}" src="${U.logo(id)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : "";
  U.fmt = n => n == null ? "—" : Number(n).toLocaleString();
  U.pct = (w, l, t = 0) => (w + l + t) ? (w + t / 2) / (w + l + t) : 0;
  U.pctStr = p => (p * 100).toFixed(1) + "%";
  U.res = g => g.pf > g.pa ? "W" : g.pf < g.pa ? "L" : "T";
  U.date = (d, opts = { month: "short", day: "numeric", year: "numeric" }) =>
    new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString(undefined, opts);
  U.recStr = r => r.w + "-" + r.l + (r.t ? "-" + r.t : "");
  U.record = games => games.reduce((r, g) => (r[U.res(g).toLowerCase()]++, r), { w: 0, l: 0, t: 0 });
  U.vsAt = g => g.site === "H" ? "vs" : g.site === "A" ? "at" : "vs";
  U.siteLbl = g => ({ H: "Home", A: "Away", N: "Neutral" }[g.site]);
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.sleep = ms => new Promise(r => setTimeout(r, ms));
  U.getJSON = async (url, ms = 12000) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
    try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); }
    finally { clearTimeout(t); }
  };

  /* ---- coaches ---- */
  U.COACHES = [
    { name: "Vince Dooley", from: 1964, to: 1988, short: "Dooley", color: "#8c8c96" },
    { name: "Ray Goff", from: 1989, to: 1995, short: "Goff", color: "#c9a227" },
    { name: "Jim Donnan", from: 1996, to: 2000, short: "Donnan", color: "#3fb6a8" },
    { name: "Mark Richt", from: 2001, to: 2015, short: "Richt", color: "#5b8def" },
    { name: "Kirby Smart", from: 2016, to: 9999, short: "Smart", color: "#e5344f" },
  ];
  // Bryan McClendon coached the 2015 season's bowl game (TaxSlayer, Jan 2 2016) as interim
  U.coachOf = g => (g.s === 2015 && g.post) ? { name: "Bryan McClendon (interim)", short: "McClendon" }
    : U.COACHES.find(c => g.s >= c.from && g.s <= c.to);
  U.coachForSeason = s => U.COACHES.find(c => s >= c.from && s <= c.to);

  /* ---- title detection ---- */
  U.isSECTitleGame = g => /SEC Championship/i.test(g.note || "") ||
    (["gadome", "mbs"].includes(g.v) && g.d.slice(5, 7) === "12" && +g.d.slice(8) <= 10 && g.oconf === "SEC");
  U.isNatTitleGame = g => /national championship/i.test(g.note || "") || (g.s === 1980 && g.post);
  U.titles = games => {
    const nat = new Set(), sec = new Set();
    games.forEach(g => {
      if (g.s >= 1980 && g.s <= 1982) sec.add(g.s); // 1980-82: won the SEC before there was a title game
      if (U.res(g) !== "W") return;
      if (U.isNatTitleGame(g)) nat.add(g.s);
      if (U.isSECTitleGame(g)) sec.add(g.s);
    });
    return { nat: [...nat].sort(), sec: [...sec].sort() };
  };
  U.isBowl = g => g.post && !U.isSECTitleGame(g);

  /* ---- tooltip ---- */
  const tip = () => U.$("#tip");
  U.showTip = (html, ev) => {
    const t = tip(); t.innerHTML = html; t.classList.add("on");
    const pad = 14, w = t.offsetWidth, h = t.offsetHeight;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
    t.style.left = x + "px"; t.style.top = y + "px";
  };
  U.hideTip = () => tip().classList.remove("on");
  U.bindTip = (el, htmlFn) => {
    el.addEventListener("pointermove", e => { const h = htmlFn(e); h ? U.showTip(h, e) : U.hideTip(); });
    el.addEventListener("pointerleave", U.hideTip);
  };

  U.toast = (msg, ms = 4000) => {
    const d = document.createElement("div"); d.className = "toast"; d.textContent = msg;
    document.body.appendChild(d); setTimeout(() => d.remove(), ms);
  };

  /* ---- distance ---- */
  U.miles = (a, b) => {
    const R = 3958.8, rad = x => x * Math.PI / 180;
    const dLat = rad(b[0] - a[0]), dLon = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
})(window.UGA);
