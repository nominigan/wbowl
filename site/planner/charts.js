// The two charts of a plan, drawn as SVG: where the money comes from each year (stacked bars) and
// savings at the end of each year (stacked areas). Today's dollars. Colours are CSS custom
// properties (planner.css), validated for colour-blind separation on the site's light and dark
// surfaces; identity is never colour alone (legend, tooltip, the year table).
//
// Copyright (C) 2026 Nominigan Financial Group. GPL-3.0-or-later; see LICENSE.

const SVG = "http://www.w3.org/2000/svg";
const W = 720, H = 280, M = { top: 12, right: 12, bottom: 28, left: 56 };

function el(name, attrs = {}, parent) {
  const e = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
}

const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `$${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `$${Math.round(v / 1e3)}k`;
  return `$${Math.round(v)}`;
};
const full = (v) => "$" + Math.round(v).toLocaleString("en-US");

// A round tick step (1, 2, 2.5 or 5 times a power of ten) so four steps cover the largest value.
function niceStep(v) {
  if (v <= 0) return 1;
  const raw = v / 4, p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw);
}

function legend(fig, series) {
  const box = fig.querySelector(".legend");
  box.replaceChildren(...series.map((s) => {
    const item = document.createElement("span");
    item.className = "key";
    const sw = document.createElement("span");
    sw.className = `swatch ${s.cls}`;
    item.append(sw, document.createTextNode(s.label));
    return item;
  }));
}

function frame(fig, years, top) {
  const plot = fig.querySelector(".plot");
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": fig.querySelector("figcaption").textContent });
  plot.replaceChildren(svg);
  const x0 = M.left, x1 = W - M.right, y0 = H - M.bottom, y1 = M.top;
  const tick = niceStep(top), ticks = Math.max(1, Math.ceil(top / tick - 1e-9));
  const ymax = tick * ticks;
  const y = (v) => y0 - (v / ymax) * (y0 - y1);
  const step = (x1 - x0) / years.length;
  const xc = (i) => x0 + step * (i + 0.5);
  const grid = el("g", { class: "grid" }, svg);
  for (let k = 0; k <= ticks; k++) {
    const v = tick * k;
    el("line", { x1: x0, x2: x1, y1: y(v), y2: y(v) }, grid);
    el("text", { x: x0 - 8, y: y(v) + 4, "text-anchor": "end" }, grid).textContent = short(v);
  }
  const every = years.length > 30 ? 5 : years.length > 12 ? 2 : 1;
  years.forEach((yr, i) => {
    if (yr % every === 0) el("text", { x: xc(i), y: H - 8, "text-anchor": "middle" }, grid).textContent = yr;
  });
  return { svg, y, xc, step, x0, x1, y0, y1 };
}

// The hover layer: a column per year, wider than the marks, that shows the year's figures.
function hover(fig, f, years, rows) {
  const tip = document.getElementById("tooltip");
  const guide = el("line", { class: "guide", y1: f.y1, y2: f.y0, x1: 0, x2: 0, visibility: "hidden" }, f.svg);
  const layer = el("g", { class: "hit" }, f.svg);
  years.forEach((yr, i) => {
    const r = el("rect", { x: f.xc(i) - f.step / 2, y: f.y1, width: f.step, height: f.y0 - f.y1, tabindex: -1 }, layer);
    const show = (ev) => {
      guide.setAttribute("x1", f.xc(i));
      guide.setAttribute("x2", f.xc(i));
      guide.setAttribute("visibility", "visible");
      tip.replaceChildren();
      const h = document.createElement("strong");
      h.textContent = yr;
      tip.append(h);
      for (const [label, cls, v] of rows(i)) {
        const line = document.createElement("div");
        const sw = document.createElement("span");
        sw.className = cls ? `swatch ${cls}` : "swatch none";
        const name = document.createElement("span");
        name.textContent = label;
        const val = document.createElement("span");
        val.className = "num";
        val.textContent = full(v);
        line.append(sw, name, val);
        tip.append(line);
      }
      tip.hidden = false;
      const pad = 14, tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = ev.clientX + pad, top = ev.clientY - th - pad;
      if (left + tw > window.innerWidth - 8) left = ev.clientX - tw - pad;
      if (top < 8) top = ev.clientY + pad;
      tip.style.left = `${left + window.scrollX}px`;
      tip.style.top = `${top + window.scrollY}px`;
    };
    r.addEventListener("pointermove", show);
    r.addEventListener("pointerenter", show);
  });
  layer.addEventListener("pointerleave", () => { tip.hidden = true; guide.setAttribute("visibility", "hidden"); });
}

export function incomeChart(fig, y) {
  const n = y.year.length;
  const fromSavings = y.year.map((_, i) => y.withdraw_taxable[i] + y.withdraw_ira[i] + y.withdraw_roth[i]);
  const series = [   // bottom to top; this order is the validated one
    { label: "Salary", cls: "s-salary", v: y.salary },
    { label: "Bank pension", cls: "s-pension", v: y.pension },
    { label: "Social Security", cls: "s-ss", v: y.social_security },
    { label: "From savings", cls: "s-savings", v: fromSavings },
  ];
  legend(fig, series);
  const totals = y.year.map((_, i) => series.reduce((t, s) => t + Math.max(0, s.v[i]), 0));
  const f = frame(fig, y.year, Math.max(...totals));
  const bw = Math.max(2, f.step * 0.72);
  const bars = el("g", { class: "bars" }, f.svg);
  for (let i = 0; i < n; i++) {
    let base = 0;
    const segs = series.map((s) => ({ s, v: Math.max(0, s.v[i]) })).filter((d) => d.v > 0.5);
    segs.forEach((d, k) => {
      const yTop = f.y(base + d.v), yBot = f.y(base);
      const gap = k > 0 ? 2 : 0;                                   // 2px surface gap between segments
      const h = Math.max(0, yBot - yTop - gap);
      const last = k === segs.length - 1;
      if (h > 0) {
        if (last && h > 4) {
          // the data end: 4px rounded top, square at the base
          const x = f.xc(i) - bw / 2, r = Math.min(4, bw / 2);
          el("path", { class: d.s.cls, d: `M${x},${yBot - gap} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + bw - r} Q${x + bw},${yTop} ${x + bw},${yTop + r} V${yBot - gap} Z` }, bars);
        } else {
          el("rect", { class: d.s.cls, x: f.xc(i) - bw / 2, y: yTop, width: bw, height: h }, bars);
        }
      }
      base += d.v;
    });
  }
  hover(fig, f, y.year, (i) => [
    ...series.filter((s) => s.v[i] > 0.5).map((s) => [s.label, s.cls, s.v[i]]),
    ["Spending", null, y.spending[i]],
    ["Tax", null, y.federal_tax[i] + y.state_tax[i] + y.gains_and_niit[i]],
  ]);
}

export function savingsChart(fig, y) {
  const series = [
    { label: "Taxable", cls: "s-taxable", v: y.end_taxable },
    { label: "Tax-deferred", cls: "s-ira", v: y.end_ira },
    { label: "Roth", cls: "s-roth", v: y.end_roth },
  ];
  legend(fig, series);
  const n = y.year.length;
  const totals = y.year.map((_, i) => series.reduce((t, s) => t + Math.max(0, s.v[i]), 0));
  const f = frame(fig, y.year, Math.max(...totals));
  const g = el("g", { class: "areas" }, f.svg);
  const below = new Array(n).fill(0);
  for (const s of series) {
    const above = below.map((b, i) => b + Math.max(0, s.v[i]));
    const top = above.map((v, i) => `${f.xc(i)},${f.y(v)}`);
    const bottom = below.map((v, i) => `${f.xc(i)},${f.y(v)}`).reverse();
    el("path", { class: `${s.cls} band`, d: `M${top.join(" L")} L${bottom.join(" L")} Z` }, g);
    above.forEach((v, i) => { below[i] = v; });
  }
  // a direct label in the middle of each band, at the year it is thickest, where the band is thick
  // enough and that year is away from the edges; the legend names the rest
  const lower = new Array(n).fill(0);
  for (const s of series) {
    let at = -1, best = 0;
    for (let i = 2; i < n - 2; i++) {
      const h = f.y(lower[i]) - f.y(lower[i] + Math.max(0, s.v[i]));
      const flat = Math.abs(s.v[i + 1] - s.v[i - 1]) < 0.25 * Math.max(1, s.v[i]);   // not on a steep edge
      if (h > best && flat) { best = h; at = i; }
    }
    if (at >= 0 && best > 22) {
      el("text", { class: "direct", x: f.xc(at), y: f.y(lower[at] + Math.max(0, s.v[at]) / 2) + 4, "text-anchor": "middle" }, f.svg).textContent = s.label;
    }
    s.v.forEach((v, i) => { lower[i] += Math.max(0, v); });
  }
  hover(fig, f, y.year, (i) => [
    ...series.map((s) => [s.label, s.cls, s.v[i]]),
    ["Total", null, totals[i]],
  ]);
}
