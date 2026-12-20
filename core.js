/* core.js – animated neural core for the dashboard.
   Everything it shows comes from your data: lit nodes = overall syllabus completion,
   the three platform rings = subject completion. Nothing is random progress. */
const Core = (() => {
  const TAU = Math.PI * 2;
  let raf = 0, cleanup = null;
  const hex = (h, a) => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
  const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

  // A stable brain-shaped point cloud, joined to its nearest neighbours.
  function buildNet() {
    const r = rng(11), nodes = [];
    const add = (x, y, z) => nodes.push({ x, y: y + .28, z, u: r(), ph: r() * TAU, lit: false });
    const N = 140;
    for (let i = 0; i < N; i++) {
      const y = 1 - 2 * (i + .5) / N, rad = Math.sqrt(1 - y * y), th = i * 2.39996;
      const x = Math.cos(th) * rad, z = Math.sin(th) * rad;
      const g = 1 + .08 * Math.sin(5 * x + 3 * y) * Math.cos(4 * z) + .05 * Math.sin(9 * y + 2 * x);
      let px = x * .92 * g, py = y * .72 * g;
      const pz = z * 1.1 * g;
      if (py < -.32) py = -.32 + (py + .32) * .4;
      px += Math.sign(px) * .07; // gap between the hemispheres
      add(px, py, pz);
    }
    for (let i = 0; i < 12; i++) { const a = r() * TAU, b = Math.acos(2 * r() - 1); add(.3 * Math.sin(b) * Math.cos(a), -.62 + .2 * Math.cos(b), -.62 + .3 * Math.sin(b) * Math.sin(a)); }
    for (let i = 0; i < 6; i++) add((r() - .5) * .08, -.75 - i * .1, -.2 - i * .03);
    const edges = [], seen = new Set(), adj = nodes.map(() => []);
    nodes.forEach((n, i) => {
      nodes.map((m, j) => ({ j, d: Math.hypot(n.x - m.x, n.y - m.y, n.z - m.z) }))
        .filter(o => o.j !== i && o.d < .5).sort((a, b) => a.d - b.d).slice(0, 3).forEach(o => {
          const k = Math.min(i, o.j) * 1000 + Math.max(i, o.j);
          if (seen.has(k)) return;
          seen.add(k); adj[i].push(edges.length); adj[o.j].push(edges.length); edges.push({ a: i, b: o.j });
        });
    });
    return { nodes, edges, adj };
  }

  function unmount() { cancelAnimationFrame(raf); raf = 0; if (cleanup) cleanup(); cleanup = null; }

  // data: { overall: 0-100|null, subjects: [{id, name, pct: 0-100|null}] }
  function mount(canvas, data) {
    unmount();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim() || '#22d3ee';
    const C = { cyan: v('--cyan'), blue: v('--blue'), green: v('--green'), violet: v('--violet'), text: v('--text'), panel: v('--panel') };
    const light = document.documentElement.dataset.theme === 'light';
    const ringCols = [C.cyan, C.blue, C.violet];
    const { nodes, edges, adj } = buildNet();
    const litShare = data.overall ? data.overall / 100 : 0;
    nodes.forEach(n => { n.lit = n.u < litShare; });
    const litCount = nodes.filter(n => n.lit).length;
    const proj = nodes.map(() => ({ x: 0, y: 0, d: 0 }));
    const mouse = { x: -999, y: -999, in: false };
    let W = 400, H = 380, dpr = 1, dirty = true, auto = .6, sy = 0, sx = 0, wave = null, pulses = [], hoverRing = -1, hoverBrain = false, last = performance.now() / 1000;

    const size = () => { W = canvas.clientWidth || 400; H = Math.round(W * .95); dpr = Math.min(2, devicePixelRatio || 1); canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px'; dirty = true; };
    const geom = () => ({ bx: W / 2, by0: H * .38, S: W * .27, px: W / 2, py: H * .82, rings: [0, 1, 2].map(i => { const rx = W * (.20 + .105 * i); return { rx, ry: rx * .25 }; }) });
    const ringAt = (x, y) => {
      const g = geom(); let best = -1, bd = .25;
      g.rings.forEach((r, i) => { const e = Math.abs(Math.hypot((x - g.px) / r.rx, (y - g.py) / r.ry) - 1); if (e < bd) { bd = e; best = i; } });
      return best < data.subjects.length ? best : -1;
    };
    const brainAt = (x, y) => { const g = geom(); return Math.hypot(x - g.bx, y - g.by0) < g.S * 1.05; };
    const pos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };

    canvas.onpointermove = e => { [mouse.x, mouse.y] = pos(e); mouse.in = true; dirty = true; };
    canvas.onpointerleave = () => { mouse.in = false; dirty = true; };
    canvas.onclick = e => {
      const [x, y] = pos(e), ring = ringAt(x, y);
      if (ring >= 0) { location.hash = '#/' + data.subjects[ring].id; return; }
      if (reduce || !brainAt(x, y)) return;
      let bi = 0, bd = 1e9;
      proj.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; bi = i; } });
      wave = { t0: performance.now() / 1000, n: nodes[bi] };
    };

    function draw(t, dt) {
      const { bx, by0, S, px, py, rings } = geom(), by = by0 + (reduce ? 0 : Math.sin(t * 1.3) * 3);
      hoverRing = mouse.in ? ringAt(mouse.x, mouse.y) : -1;
      hoverBrain = mouse.in && hoverRing < 0 && brainAt(mouse.x, mouse.y);
      canvas.style.cursor = hoverRing >= 0 || (hoverBrain && !reduce) ? 'pointer' : 'crosshair';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';
      ctx.lineCap = 'round'; ctx.lineWidth = 1;

      // outer HUD circles
      ctx.setLineDash([2, 9]); ctx.lineDashOffset = -t * 10; ctx.strokeStyle = hex(C.cyan, .35);
      ctx.beginPath(); ctx.arc(bx, by, S * 1.16, 0, TAU); ctx.stroke();
      ctx.setLineDash([28, 10, 3, 10]); ctx.lineDashOffset = t * 14; ctx.strokeStyle = hex(C.blue, .3);
      ctx.beginPath(); ctx.arc(bx, by, S * 1.3, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);

      // platform glow and expanding scan ring
      const glow = ctx.createRadialGradient(px, py, 0, px, py, rings[2].rx);
      glow.addColorStop(0, hex(C.cyan, light ? .12 : .26)); glow.addColorStop(1, hex(C.cyan, 0));
      ctx.fillStyle = glow; ctx.beginPath(); ctx.ellipse(px, py, rings[2].rx, rings[2].ry, 0, 0, TAU); ctx.fill();
      const s = (t * .4) % 1;
      ctx.strokeStyle = hex(C.cyan, (1 - s) * .5); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(px, py, rings[2].rx * 1.12 * s, rings[2].ry * 1.12 * s, 0, 0, TAU); ctx.stroke();

      // subject rings (arc length = that subject's syllabus completion)
      rings.forEach((rg, i) => {
        const col = ringCols[i], sub = data.subjects[i], pct = (sub && sub.pct) || 0, hot = hoverRing === i;
        ctx.lineWidth = 1; ctx.strokeStyle = hex(col, hot ? .65 : .3);
        ctx.beginPath(); ctx.ellipse(px, py, rg.rx, rg.ry, 0, 0, TAU); ctx.stroke();
        ctx.setLineDash([1, 7]); ctx.lineDashOffset = t * (6 + i * 3) * (i % 2 ? -1 : 1); ctx.strokeStyle = hex(col, .5);
        ctx.beginPath(); ctx.ellipse(px, py, rg.rx + 6, rg.ry + 1.6, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        if (pct > 0) {
          ctx.lineWidth = hot ? 5 : 3.5; ctx.strokeStyle = hex(col, .95);
          if (!light) { ctx.shadowColor = col; ctx.shadowBlur = hot ? 16 : 9; }
          ctx.beginPath(); ctx.ellipse(px, py, rg.rx, rg.ry, 0, -Math.PI / 2, -Math.PI / 2 + TAU * pct / 100); ctx.stroke(); ctx.shadowBlur = 0;
        }
        const a = t * (.5 + i * .18) + i * 2;
        ctx.fillStyle = hex(col, 1); ctx.beginPath(); ctx.arc(px + Math.cos(a) * rg.rx, py + Math.sin(a) * rg.ry, 2.6, 0, TAU); ctx.fill();
      });

      // light beams from platform to core
      const top = by + S * .98;
      for (let k = 0; k < 17; k++) {
        const f = k / 16 - .5, al = Math.max(0, .12 + .14 * Math.sin(t * 2 + k * 1.7));
        const gr = ctx.createLinearGradient(0, py, 0, top); gr.addColorStop(0, hex(C.cyan, al * 2)); gr.addColorStop(1, hex(C.cyan, 0));
        ctx.strokeStyle = gr; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + f * rings[0].rx * 1.5, py); ctx.lineTo(bx + f * S * .9, top); ctx.stroke();
      }

      // core halo
      const halo = ctx.createRadialGradient(bx, by, 0, bx, by, S * 1.2);
      halo.addColorStop(0, hex(C.cyan, light ? .08 : .14)); halo.addColorStop(1, hex(C.cyan, 0));
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(bx, by, S * 1.2, 0, TAU); ctx.fill();

      // project the brain
      sy += ((mouse.in ? (mouse.x / W - .5) * 1.3 : 0) - sy) * Math.min(1, dt * 4);
      sx += ((mouse.in ? (mouse.y / H - .4) * .5 : 0) - sx) * Math.min(1, dt * 4);
      const ay = auto + sy, ax = .08 + sx, cyy = Math.cos(ay), syy = Math.sin(ay), cxx = Math.cos(ax), sxx = Math.sin(ax);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i], x1 = n.x * cyy + n.z * syy, z1 = -n.x * syy + n.z * cyy, y1 = n.y * cxx - z1 * sxx, z2 = n.y * sxx + z1 * cxx, k = 3.4 / (3.4 - z2), p = proj[i];
        p.x = bx + x1 * S * k; p.y = by - y1 * S * k; p.d = Math.max(0, Math.min(1, (z2 + 1.2) / 2.4));
      }
      const near = i => mouse.in && Math.hypot(proj[i].x - mouse.x, proj[i].y - mouse.y) < 64;

      // edges: ambient, completed, hovered
      const batch = (test, style) => {
        ctx.strokeStyle = style; ctx.beginPath(); let any = false;
        edges.forEach(e => { if (test(e)) { ctx.moveTo(proj[e.a].x, proj[e.a].y); ctx.lineTo(proj[e.b].x, proj[e.b].y); any = true; } });
        if (any) ctx.stroke();
      };
      ctx.lineWidth = .8;
      batch(() => true, hex(C.cyan, light ? .22 : .16));
      batch(e => nodes[e.a].lit && nodes[e.b].lit, hex(C.green, .55));
      if (mouse.in && hoverBrain) batch(e => near(e.a) && near(e.b), hex(C.cyan, .95));

      // signals travelling along connections
      if (!reduce) {
        if (pulses.length < 12 && Math.random() < dt * 6) pulses.push({ e: (Math.random() * edges.length) | 0, t: 0, dir: 1, sp: .8 + Math.random() * .8 });
        pulses = pulses.filter(p => {
          p.t += dt * p.sp;
          if (p.t >= 1) {
            const e = edges[p.e], end = p.dir > 0 ? e.b : e.a, nx = adj[end];
            if (!nx.length || Math.random() > .7) return false;
            const ne = nx[(Math.random() * nx.length) | 0]; p.dir = edges[ne].a === end ? 1 : -1; p.e = ne; p.t = 0; return true;
          }
          const e = edges[p.e], a = proj[p.dir > 0 ? e.a : e.b], b = proj[p.dir > 0 ? e.b : e.a];
          ctx.fillStyle = hex(C.cyan, 1);
          if (!light) { ctx.shadowColor = C.cyan; ctx.shadowBlur = 8; }
          ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * p.t, a.y + (b.y - a.y) * p.t, 2.2, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
          return true;
        });
      }

      // nodes
      const now = performance.now() / 1000, wr = wave ? (now - wave.t0) * 1.8 : -1;
      if (wave && wr > 3.4) wave = null;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i], p = proj[i];
        let r = (1.1 + 1.7 * p.d) * (n.lit ? 1.35 : 1) + (reduce ? 0 : .35 * Math.sin(t * 2 + n.ph)), a = .3 + .7 * p.d, col = n.lit ? C.green : C.cyan;
        if (wave) {
          const w = Math.exp(-Math.pow(Math.hypot(n.x - wave.n.x, n.y - wave.n.y, n.z - wave.n.z) - wr, 2) / .06);
          if (w > .05) { r += w * 3; a = Math.min(1, a + w); col = light ? C.blue : '#ffffff'; }
        }
        if (mouse.in && hoverBrain) { const d = Math.hypot(p.x - mouse.x, p.y - mouse.y); if (d < 64) { r += (1 - d / 64) * 3.2; a = 1; } }
        ctx.fillStyle = hex(col, a); ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(.6, r), 0, TAU); ctx.fill();
      }

      // labels and tooltip
      ctx.globalCompositeOperation = 'source-over';
      ctx.font = '10px ui-monospace,Menlo,Consolas,monospace'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = hex(C.cyan, .8); ctx.fillText('CORE // LIVE', 10, 16);
      ctx.fillStyle = hex(C.text, .55); ctx.fillText(`${litCount}/${nodes.length} NODES LIT`, 10, H - 10);
      let tip = '';
      if (hoverRing >= 0) { const s2 = data.subjects[hoverRing]; tip = `${s2.name} · ${s2.pct === null ? 'no chapters yet' : s2.pct + '%'} · click to open`; }
      else if (hoverBrain) tip = `Readiness ${data.overall === null ? '—' : data.overall + '%'}${reduce ? '' : ' · click to send a pulse'}`;
      if (tip) {
        ctx.font = '12px ui-monospace,Menlo,Consolas,monospace';
        const w = ctx.measureText(tip).width + 16, tx = Math.min(W - w - 4, Math.max(4, mouse.x + 12)), ty = Math.max(4, mouse.y - 34);
        ctx.fillStyle = hex(C.panel, .94); ctx.strokeStyle = hex(C.cyan, .8); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.rect(tx, ty, w, 24); ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.text; ctx.textBaseline = 'middle'; ctx.fillText(tip, tx + 8, ty + 12);
      }
    }

    const frame = () => {
      if (!canvas.isConnected) { unmount(); return; }
      raf = requestAnimationFrame(frame);
      const now = performance.now() / 1000, dt = Math.min(.05, now - last); last = now;
      if (document.hidden || (reduce && !dirty)) return;
      dirty = false;
      if (!reduce) auto += dt * .3;
      draw(reduce ? 2 : now, dt);
    };
    const ro = new ResizeObserver(() => { if (Math.abs(canvas.clientWidth - W) > 1) size(); });
    ro.observe(canvas);
    cleanup = () => { ro.disconnect(); canvas.onpointermove = canvas.onpointerleave = canvas.onclick = null; };
    size();
    raf = requestAnimationFrame(frame);
  }
  return { mount, unmount };
})();
