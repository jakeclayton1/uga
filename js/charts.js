/* Tiny dependency-free SVG charts with hover tooltips. */
(function (U) {
  const NS = "http://www.w3.org/2000/svg";
  const C = U.charts = {};

  const scale = (d0, d1, r0, r1) => v => r0 + (v - d0) / ((d1 - d0) || 1) * (r1 - r0);
  const niceTicks = (min, max, n = 5) => {
    const span = max - min || 1, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || mag * 10;
    const out = []; for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  };
  C.niceTicks = niceTicks;

  function frame(el, h, m) {
    const w = Math.max(280, el.clientWidth || 640);
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"></svg>`;
    const svg = el.firstChild;
    return { svg, w, h, m, iw: w - m.l - m.r, ih: h - m.t - m.b };
  }
  const add = (p, tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    p.appendChild(n); return n;
  };
  C.add = add;

  function yAxis(f, y, ticks, fmt = v => v) {
    const g = add(f.svg, "g", { class: "axis" });
    ticks.forEach(t => {
      add(g, "line", { x1: f.m.l, x2: f.w - f.m.r, y1: y(t), y2: y(t), class: t === 0 ? "zero" : "gridline" });
      add(g, "text", { x: f.m.l - 6, y: y(t) + 4, "text-anchor": "end" }, fmt(t));
    });
  }
  function xLabels(f, items, x, every = 1) {
    const g = add(f.svg, "g", { class: "axis" });
    let lastX = -1e9; // drop labels that would collide with the previous one
    items.forEach((it, i) => {
      const px = x(it.v), wd = String(it.label).length * 6.2 + 8;
      if (i % every === 0 && px - lastX >= wd) { add(g, "text", { x: px, y: f.h - f.m.b + 16, "text-anchor": "middle" }, it.label); lastX = px; }
    });
  }

  /* Coach/era bands behind a year axis */
  function bands(f, x, list, halfStep) {
    list.forEach((b, i) => {
      const x0 = x(b.from) - halfStep, x1 = x(b.to) + halfStep;
      add(f.svg, "rect", { x: x0, y: f.m.t, width: Math.max(0, x1 - x0), height: f.ih, class: "era-band" + (i % 2 ? " alt" : "") });
      add(f.svg, "text", { x: (x0 + x1) / 2, y: f.m.t + 12, "text-anchor": "middle", class: "lbl" }, b.label);
    });
  }

  /* Diverging columns: up (e.g. wins) and down (losses) per x. opts.data: [{x, up, down, tip, mark}] */
  C.updown = function (el, opts) {
    const f = frame(el, opts.height || 260, { t: 20, r: 10, b: 26, l: 34 });
    const xs = opts.data.map(d => d.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const step = f.iw / (x1 - x0 + 1), x = scale(x0, x1, f.m.l + step / 2, f.w - f.m.r - step / 2);
    const maxUp = Math.max(...opts.data.map(d => d.up), 1), maxDn = Math.max(...opts.data.map(d => d.down), 1);
    const y = scale(-maxDn, maxUp, f.h - f.m.b, f.m.t + 14);
    if (opts.bands) bands(f, x, opts.bands, step / 2);
    yAxis(f, y, niceTicks(-maxDn, maxUp, 6).filter(t => Number.isInteger(t)), t => Math.abs(t));
    const bw = Math.max(2, step - 3);
    opts.data.forEach(d => {
      const cx = x(d.x);
      if (d.up) add(f.svg, "rect", { x: cx - bw / 2, y: y(d.up), width: bw, height: y(0) - y(d.up) - 1, rx: Math.min(4, bw / 2), fill: d.mark ? "#c9a227" : "var(--win)" });
      if (d.down) add(f.svg, "rect", { x: cx - bw / 2, y: y(0) + 1, width: bw, height: y(-d.down) - y(0) - 1, rx: Math.min(4, bw / 2), fill: "var(--loss)" });
      if (d.mark) add(f.svg, "text", { x: cx, y: y(d.up) - 4, "text-anchor": "middle", "font-size": 11 }, "🏆");
    });
    xLabels(f, opts.data.map(d => ({ v: d.x, label: "'" + String(d.x).slice(2) })), x, Math.ceil(40 / step));
    const hit = add(f.svg, "rect", { x: f.m.l, y: f.m.t, width: f.iw, height: f.ih, fill: "transparent" });
    const pick = e => { const r = f.svg.getBoundingClientRect(); const px = (e.clientX - r.left) * f.w / r.width;
      return opts.data.find(d => Math.abs(x(d.x) - px) <= step / 2); };
    U.bindTip(hit, e => pick(e)?.tip);
    if (opts.onClick) { hit.style.cursor = "pointer"; hit.addEventListener("click", e => { const d = pick(e); d && opts.onClick(d); }); }
  };

  /* Lines with shared crosshair. series: [{name, color, pts:[{x,y,tip?}], width?, dots?}] */
  C.lines = function (el, opts) {
    const f = frame(el, opts.height || 260, { t: 20, r: 14, b: 26, l: 42 });
    const all = opts.series.flatMap(s => s.pts);
    if (!all.length) { el.innerHTML = '<div class="empty">No data for this view.</div>'; return; }
    const xMin = opts.xMin ?? Math.min(...all.map(p => p.x)), xMax = opts.xMax ?? Math.max(...all.map(p => p.x));
    let yMin = opts.yMin ?? Math.min(...all.map(p => p.y)), yMax = opts.yMax ?? Math.max(...all.map(p => p.y));
    if (opts.yPad !== false) { const pad = (yMax - yMin) * .08 || 1; yMin = opts.yMin ?? yMin - pad; yMax = opts.yMax ?? yMax + pad; }
    const x = scale(xMin, xMax, f.m.l, f.w - f.m.r), y = scale(yMin, yMax, f.h - f.m.b, f.m.t);
    if (opts.bands) bands(f, x, opts.bands, 0);
    yAxis(f, y, opts.yTicks || niceTicks(yMin, yMax, 5), opts.yFmt);
    if (opts.ref != null) add(f.svg, "line", { x1: f.m.l, x2: f.w - f.m.r, y1: y(opts.ref), y2: y(opts.ref), class: "zero", "stroke-dasharray": "4 4" });
    if (opts.xTicks) xLabels(f, opts.xTicks, x);
    opts.series.forEach(s => {
      if (s.area) {
        const base = y(opts.areaBase ?? yMin);
        const d = s.pts.map((p, i) => (i ? "L" : "M") + x(p.x) + "," + y(p.y)).join("") + `L${x(s.pts.at(-1).x)},${base}L${x(s.pts[0].x)},${base}Z`;
        add(f.svg, "path", { d, fill: s.color, opacity: .12 });
      }
      const d = s.pts.map((p, i) => (i && !p.gap ? "L" : "M") + x(p.x).toFixed(1) + "," + y(p.y).toFixed(1)).join("");
      add(f.svg, "path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 2, "stroke-linejoin": "round", "stroke-linecap": "round" });
      if (s.dots) s.pts.forEach(p => add(f.svg, "circle", { cx: x(p.x), cy: y(p.y), r: 4, fill: p.color || s.color, stroke: "var(--surface)", "stroke-width": 2 }));
      if (s.endLabel && s.pts.length) { const p = s.pts.at(-1); add(f.svg, "text", { x: x(p.x) - 4, y: y(p.y) - 8, "text-anchor": "end", class: "lbl" }, s.endLabel); }
    });
    (opts.marks || []).forEach(m => add(f.svg, "text", { x: x(m.x), y: y(m.y) - 8, "text-anchor": "middle", "font-size": 12 }, m.text));
    const cross = add(f.svg, "line", { y1: f.m.t, y2: f.h - f.m.b, stroke: "var(--text-3)", "stroke-dasharray": "3 3", visibility: "hidden" });
    const dot = add(f.svg, "circle", { r: 5, fill: "var(--text)", stroke: "var(--surface)", "stroke-width": 2, visibility: "hidden" });
    const hit = add(f.svg, "rect", { x: f.m.l, y: f.m.t, width: f.iw, height: f.ih, fill: "transparent" });
    const main = opts.series[0].pts;
    const near = e => {
      const r = f.svg.getBoundingClientRect(), px = (e.clientX - r.left) * f.w / r.width;
      let best = null, bd = 1e9; main.forEach(p => { const dd = Math.abs(x(p.x) - px); if (dd < bd) { bd = dd; best = p; } });
      return best;
    };
    U.bindTip(hit, e => {
      const p = near(e); if (!p) return null;
      cross.setAttribute("x1", x(p.x)); cross.setAttribute("x2", x(p.x)); cross.setAttribute("visibility", "visible");
      dot.setAttribute("cx", x(p.x)); dot.setAttribute("cy", y(p.y)); dot.setAttribute("visibility", "visible");
      return opts.tip ? opts.tip(p) : p.tip;
    });
    hit.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); });
    if (opts.onClick) { hit.style.cursor = "pointer"; hit.addEventListener("click", e => { const p = near(e); p && opts.onClick(p); }); }
  };

  /* Diverging horizontal-axis columns for signed values (margins). data: [{label, value, tip, onClick}] */
  C.margins = function (el, opts) {
    const f = frame(el, opts.height || 230, { t: 14, r: 8, b: 30, l: 34 });
    const n = opts.data.length; if (!n) { el.innerHTML = '<div class="empty">No completed games yet.</div>'; return; }
    const m = Math.max(7, ...opts.data.map(d => Math.abs(d.value)));
    const y = scale(-m, m, f.h - f.m.b, f.m.t), step = f.iw / n, bw = Math.min(38, step - 4);
    yAxis(f, y, niceTicks(-m, m, 4), t => (t > 0 ? "+" : "") + t);
    opts.data.forEach((d, i) => {
      const cx = f.m.l + step * (i + .5), v = d.value;
      const r = add(f.svg, "rect", { x: cx - bw / 2, y: v >= 0 ? y(v) : y(0) + 1, width: bw, height: Math.max(2, Math.abs(y(v) - y(0)) - 1),
        rx: Math.min(4, bw / 2), fill: v > 0 ? "var(--win)" : v < 0 ? "var(--loss)" : "var(--tie)" });
      add(f.svg, "text", { x: cx, y: v >= 0 ? y(v) - 4 : y(v) + 12, "text-anchor": "middle", class: "lbl" }, (v > 0 ? "+" : "") + v);
      add(f.svg, "text", { x: cx, y: f.h - f.m.b + 16, "text-anchor": "middle", class: "lbl", "font-size": 10 }, d.label);
      const hit = add(f.svg, "rect", { x: cx - step / 2, y: f.m.t, width: step, height: f.ih, fill: "transparent", style: "cursor:pointer" });
      U.bindTip(hit, () => d.tip);
      if (d.onClick) hit.addEventListener("click", d.onClick);
      r.style.pointerEvents = "none";
    });
  };

  /* Grouped vertical bars. groups: [{label, values:[...]}], series: [{name,color}] */
  C.grouped = function (el, opts) {
    const f = frame(el, opts.height || 240, { t: 14, r: 8, b: 26, l: 30 });
    const max = Math.max(...opts.groups.flatMap(g => g.values), 1);
    const y = scale(0, max * 1.12, f.h - f.m.b, f.m.t);
    yAxis(f, y, niceTicks(0, max * 1.12, 4));
    const gw = f.iw / opts.groups.length, ns = opts.series.length, bw = Math.min(22, (gw - 12) / ns - 2);
    opts.groups.forEach((g, gi) => {
      const gx = f.m.l + gw * gi + gw / 2 - (ns * (bw + 2)) / 2;
      g.values.forEach((v, si) => {
        const r = add(f.svg, "rect", { x: gx + si * (bw + 2), y: y(v), width: bw, height: Math.max(1, y(0) - y(v)), rx: Math.min(4, bw / 2), fill: opts.series[si].color });
        U.bindTip(r, () => `<b>${U.esc(opts.series[si].name)} · ${U.esc(g.label)}</b>${v.toFixed(1)} pts per game`);
      });
      add(f.svg, "text", { x: f.m.l + gw * gi + gw / 2, y: f.h - f.m.b + 16, "text-anchor": "middle", class: "lbl" }, g.label);
    });
  };

  /* Football field with ball spot (0..100 = own goal..opp goal for the offense) */
  C.field = function (el, opts) {
    const w = 600, h = 150;
    const x = yd => 50 + yd * 5;
    let s = `<svg class="field" viewBox="0 0 ${w} ${h}" role="img" aria-label="Field position">
      <defs><pattern id="turf" width="50" height="${h}" patternUnits="userSpaceOnUse"><rect width="25" height="${h}" fill="#2f7d32"/><rect x="25" width="25" height="${h}" fill="#2a7230"/></pattern></defs>
      <rect width="${w}" height="${h}" fill="url(#turf)"/>
      <rect width="50" height="${h}" fill="${opts.leftColor || "#ba0c2f"}"/><rect x="${w - 50}" width="50" height="${h}" fill="${opts.rightColor || "#333"}"/>
      <text x="25" y="${h / 2}" fill="#fff" font-size="14" font-weight="800" text-anchor="middle" transform="rotate(-90 25 ${h / 2})">${U.esc(opts.leftName || "")}</text>
      <text x="${w - 25}" y="${h / 2}" fill="#fff" font-size="14" font-weight="800" text-anchor="middle" transform="rotate(90 ${w - 25} ${h / 2})">${U.esc(opts.rightName || "")}</text>`;
    for (let yd = 10; yd < 100; yd += 10) {
      s += `<line x1="${x(yd)}" x2="${x(yd)}" y1="0" y2="${h}" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/>`;
      s += `<text x="${x(yd)}" y="18" fill="rgba(255,255,255,.8)" font-size="11" text-anchor="middle" font-weight="700">${yd <= 50 ? yd : 100 - yd}</text>`;
    }
    if (opts.ball != null) {
      const bx = x(opts.ball);
      if (opts.toGo != null) {
        const fd = x(U.clamp(opts.ball + opts.dir * opts.toGo, 0, 100));
        s += `<rect x="${Math.min(bx, fd)}" y="30" width="${Math.abs(fd - bx)}" height="${h - 60}" fill="rgba(255,214,0,.18)"/>`;
        s += `<line x1="${fd}" x2="${fd}" y1="0" y2="${h}" stroke="#ffd600" stroke-width="3"/>`;
      }
      s += `<line x1="${bx}" x2="${bx}" y1="0" y2="${h}" stroke="#4aa3ff" stroke-width="3"/>`;
      s += `<ellipse cx="${bx}" cy="${h / 2}" rx="13" ry="8" fill="#7a3e12" stroke="#fff" stroke-width="1.5"/><line x1="${bx - 5}" x2="${bx + 5}" y1="${h / 2}" y2="${h / 2}" stroke="#fff"/>`;
    }
    el.innerHTML = s + "</svg>";
  };
})(window.UGA);
