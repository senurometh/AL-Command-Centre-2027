/* charts.js – small dependency-free SVG charts (bar, line, doughnut). Works offline. */
const Charts = (() => {
  const COLORS = ['#22d3ee', '#4f8ff7', '#a78bfa', '#34d399', '#fbbf24', '#f87171', '#94a3b8'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const empty = (el, msg) => { el.innerHTML = `<div class="empty">${esc(msg)}</div>`; };
  const legend = items => `<div class="legend">${items.map(i => `<span><i style="background:${i.color}"></i>${esc(i.name)}</span>`).join('')}</div>`;
  const nice = v => { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 4, 5, 10].map(m => m * p).find(n => n >= v); };

  // opts: {labels, series:[{name, values, color?}], stacked, max, unit, emptyText, type}
  function xy(el, o) {
    const values = o.series.flatMap(s => s.values).filter(v => v !== null);
    if (!o.labels.length || !values.length || (!o.allowZero && !values.some(v => v > 0))) return empty(el, o.emptyText || 'Not enough data yet.');
    const W = Math.max(260, el.clientWidth || 500), H = 220, L0 = 34, B = 28, T = 10, w = W - L0 - 4, h = H - B - T;
    const totals = o.stacked ? o.labels.map((_, i) => o.series.reduce((t, s) => t + (s.values[i] || 0), 0)) : values;
    const max = o.max || nice(Math.max(...totals));
    const y = v => T + h - v / max * h;
    const slot = w / o.labels.length;
    const every = Math.ceil(46 / slot);
    let svg = '';
    for (let i = 0; i <= 4; i++) {
      const v = max * i / 4;
      svg += `<line x1="${L0}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L0 - 5}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>`;
    }
    o.labels.forEach((lab, i) => { if (i % every === 0) svg += `<text x="${L0 + slot * (i + .5)}" y="${H - 8}" text-anchor="middle">${esc(lab)}</text>`; });
    o.series.forEach((s, si) => {
      const color = s.color || COLORS[si % COLORS.length];
      const tip = i => `<title>${esc(o.labels[i])} – ${esc(s.name)}: ${+s.values[i].toFixed(2)}${esc(o.unit || '')}</title>`;
      if (o.type === 'line') {
        const pts = s.values.map((v, i) => v === null ? null : [L0 + slot * (i + .5), y(v), i]).filter(Boolean);
        if (pts.length > 1) svg += `<polyline fill="none" stroke="${color}" stroke-width="2" points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}"/>`;
        pts.forEach(p => { svg += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${color}">${tip(p[2])}</circle>`; });
      } else {
        const bw = Math.min(34, slot * .75 / (o.stacked ? 1 : o.series.length));
        s.values.forEach((v, i) => {
          if (!v) return;
          const below = o.stacked ? o.series.slice(0, si).reduce((t, p) => t + (p.values[i] || 0), 0) : 0;
          const x = L0 + slot * (i + .5) - (o.stacked ? bw / 2 : bw * o.series.length / 2 - bw * si);
          svg += `<rect x="${x}" y="${y(below + v)}" width="${Math.max(1, bw - 1)}" height="${v / max * h}" rx="2" fill="${color}">${tip(i)}</rect>`;
        });
      }
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || 'Chart')}">${svg}</svg>` +
      legend(o.series.map((s, i) => ({ name: s.name + (o.unit ? ` (${o.unit.trim()})` : ''), color: s.color || COLORS[i % COLORS.length] })));
  }

  // items: [{name, value, color?}]
  function doughnut(el, o) {
    const items = o.items.map((it, i) => ({ ...it, color: it.color || COLORS[i % COLORS.length] })).filter(i => i.value > 0);
    const total = items.reduce((t, i) => t + i.value, 0);
    if (!total) return empty(el, o.emptyText || 'Not enough data yet.');
    const R = 70, C = 2 * Math.PI * R;
    let off = 0, svg = '';
    items.forEach(i => {
      const len = i.value / total * C;
      svg += `<circle r="${R}" cx="100" cy="95" fill="none" stroke="${i.color}" stroke-width="28" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 100 95)"><title>${esc(i.name)}: ${+i.value.toFixed(2)}${esc(o.unit || '')}</title></circle>`;
      off += len;
    });
    el.innerHTML = `<svg viewBox="0 0 200 190" style="max-width:230px;margin:auto" role="img" aria-label="${esc(o.title || 'Doughnut chart')}">${svg}</svg>` +
      legend(items.map(i => ({ name: `${i.name}: ${+i.value.toFixed(1)}${o.unit || ''} (${Math.round(i.value / total * 100)}%)`, color: i.color })));
  }

  return { COLORS, bar: xy, line: (el, o) => xy(el, { ...o, type: 'line', allowZero: true }), doughnut };
})();
