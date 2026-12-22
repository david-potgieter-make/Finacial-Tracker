'use strict';
const chartReg = {};

function niceTicks(min, max, n = 4) {
  if (max === min) max = min + 1;
  const raw = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const t0 = Math.floor(min / step) * step, t1 = Math.ceil(max / step) * step, out = [];
  for (let v = t0; v <= t1 + step / 2; v += step) out.push(+v.toFixed(6));
  return out;
}
const labelOf = (l, long) => l.length === 10 ? (long ? longDate(l) : shortDate(l)) : l.length === 7 ? (long ? monthLong(l) : monthLabel(l)) : l;

/* line | area | bar chart. c = widget ctx {w,h,pid,wid} */
function chart(c, { type, labels, series, fmt = money0 }) {
  const id = c.pid + '|' + c.wid;
  const legend = series.length > 1 ? `<div class="legend sm">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  const W = Math.max(220, c.w), H = Math.max(110, c.h - (legend ? 26 : 0));
  const pl = 46, pr = 10, pt = 10, pb = 22, iw = W - pl - pr, ih = H - pt - pb, n = labels.length;
  const all = series.flatMap(s => s.values);
  const ticks = niceTicks(Math.min(0, ...all), Math.max(...all, 1), Math.max(2, Math.floor(ih / 44)));
  const t0 = ticks[0], t1 = ticks[ticks.length - 1];
  const Y = v => pt + ih - (v - t0) / (t1 - t0 || 1) * ih;
  const bar = type === 'bar', slot = iw / n;
  const X = i => bar ? pl + slot * (i + .5) : pl + (n > 1 ? i / (n - 1) * iw : iw / 2);
  let g = ticks.map(t => `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}"/><text class="ax" x="${pl - 8}" y="${Y(t) + 4}" text-anchor="end">${shortMoney(t)}</text>`).join('');
  const every = Math.ceil(n / Math.max(2, Math.floor(iw / 62)));
  g += labels.map((l, i) => i % every === 0 ? `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 && !bar ? 'start' : 'middle'}">${labelOf(l)}</text>` : '').join('');
  if (t0 < 0) g += `<line class="zero" x1="${pl}" x2="${W - pr}" y1="${Y(0)}" y2="${Y(0)}"/>`;
  let marks = '';
  if (bar) {
    const k = series.length, bw = Math.max(1.5, Math.min(26, slot * .72 / k));
    series.forEach((s, si) => s.values.forEach((v, i) => {
      if (!v) return; const x = X(i) - bw * k / 2 + si * bw, y = Y(Math.max(v, 0)), h = Math.abs(Y(v) - Y(0));
      marks += `<rect class="bar" style="animation-delay:${(i * 12) % 400}ms" x="${x.toFixed(1)}" y="${(v >= 0 ? y : Y(0)).toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${s.color}"/>`;
    }));
  } else {
    series.forEach((s, si) => {
      const pts = s.values.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
      const d = 'M' + pts.join('L');
      if (type === 'area') marks += `<defs><linearGradient id="g${si}-${id.replace(/\W/g, '')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".38"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs><path class="area" d="${d}L${X(n - 1)},${Y(0)}L${X(0)},${Y(0)}Z" fill="url(#g${si}-${id.replace(/\W/g, '')})"/>`;
      marks += `<path class="ln" pathLength="1" d="${d}" stroke="${s.color}"/>`;
    });
  }
  chartReg[id] = { type, labels, series, fmt, pl, pr, iw, W, n, bar, slot };
  return `<div class="chartbox" data-cid="${esc(id)}">${legend}<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${g}${marks}<line class="xh" y1="${pt}" y2="${pt + ih}" x1="0" x2="0"/></svg></div>`;
}
function bindCharts(root) {
  $$('.chartbox', root).forEach(box => {
    const r = chartReg[box.dataset.cid], svg = $('svg', box); if (!r || !svg) return;
    const xh = $('.xh', svg);
    svg.addEventListener('mousemove', e => {
      const b = svg.getBoundingClientRect(), sx = (e.clientX - b.left) * (r.W / b.width);
      let i = r.bar ? Math.floor((sx - r.pl) / r.slot) : Math.round((sx - r.pl) / r.iw * (r.n - 1));
      i = Math.max(0, Math.min(r.n - 1, i)); if (sx < r.pl - 4) return tip.hide();
      const x = r.bar ? r.pl + r.slot * (i + .5) : r.pl + (r.n > 1 ? i / (r.n - 1) * r.iw : r.iw / 2);
      xh.setAttribute('x1', x); xh.setAttribute('x2', x); xh.style.opacity = r.bar ? 0 : 1;
      tip.show(`<b>${labelOf(r.labels[i], true)}</b>` + r.series.map(s => `<div><i style="background:${s.color}"></i>${esc(s.name)} <span>${r.fmt(s.values[i])}</span></div>`).join(''), e.clientX, e.clientY);
    });
    svg.addEventListener('mouseleave', () => { tip.hide(); xh.style.opacity = 0; });
  });
}

function donut(c, items, centerLabel) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return `<div class="empty">No spending logged in this range yet.</div>`;
  const size = Math.max(110, Math.min(c.h - 6, 190, c.w - 20)), R = 46, C = 2 * Math.PI * R;
  let acc0 = 0;
  const arcs = items.map(it => {
    const f = it.value / total, len = Math.max(0, f * C - (items.length > 1 ? 2 : 0));
    const el = `<circle class="arc" r="${R}" cx="60" cy="60" stroke="${it.color}" stroke-dasharray="${len} ${C}" stroke-dashoffset="${-acc0 * C}" transform="rotate(-90 60 60)"><title>${esc(it.label)}: ${money0(it.value)} (${(f * 100).toFixed(0)}%)</title></circle>`;
    acc0 += f; return el;
  }).join('');
  return `<div class="donutwrap"><svg class="donut" viewBox="0 0 120 120" width="${size}" height="${size}"><circle r="${R}" cx="60" cy="60" class="dtrack"/>${arcs}<text x="60" y="58" text-anchor="middle" class="dv">${shortMoney(total)}</text><text x="60" y="72" text-anchor="middle" class="dl">${centerLabel || 'total'}</text></svg>
  <ul class="dleg">${items.slice(0, 9).map(it => `<li><i style="background:${it.color}"></i><span>${esc(it.label)}</span><b>${money0(it.value)}</b><em>${(it.value / total * 100).toFixed(0)}%</em></li>`).join('')}</ul></div>`;
}
