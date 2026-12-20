/* script.js – state, safe HTML, forms, routing, saving, reminders */
const App = (() => {
  const SECTIONS = [
    ['dashboard', 'Dashboard', '◉'], ['countdown', 'Mission Countdown', '⏱'], ['planner', 'Weekly Planner', '▦'],
    ['missions', 'Daily Missions', '✓'], ['physics', 'Physics', 'Φ'], ['maths', 'Combined Mathematics', '∑'],
    ['ict', 'ICT', '⌨'], ['papers', 'Paper Day', '✎'], ['analytics', 'Analytics', '◔'],
    ['reviews', 'Weekly Reviews', '↻'], ['quotes', 'Motivational Quotes', '❝'], ['settings', 'Settings and Backup', '⚙'],
  ];
  const TYPES = { study: 'Independent study', class: 'Class', practice: 'Practice', revision: 'Revision', paper: 'Paper', practical: 'Practical', task: 'Task work', other: 'Other' };
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  const tpl = (id, day, title, subject, type, start = '', end = '') => ({ id, day, title, subject, type, start, end });
  const defaultSettings = () => ({
    id: 'settings', theme: 'navy', prepStart: '2026-12-07', examDate: '2027-08-07', examTime: '08:30',
    subjects: [
      { id: 'physics', name: 'Physics', priority: 1, weeklyTarget: 0, focus: 'Highest priority. Rebuild from the beginning; recover weak areas; theory and numerical problem solving.', currentChapter: '' },
      { id: 'maths', name: 'Combined Mathematics', priority: 2, weeklyTarget: 0, focus: 'Daily practice; fundamentals; speed and accuracy. Pure and Applied tracked separately.', currentChapter: '' },
      { id: 'ict', name: 'ICT', priority: 3, weeklyTarget: 0, focus: 'Maintain progress; finish the syllabus; revise theory and practical work.', currentChapter: '' },
    ],
    dailyTarget: 0, countClasses: true, weights: { high: 3, medium: 2, low: 1 }, masteryRevision: 80, masteryMark: 75,
    timetable: [
      tpl('mon', 0, 'Independent study', 'general', 'study'),
      tpl('tue', 1, 'Independent study', 'general', 'study'),
      tpl('wed', 2, 'Physics class', 'physics', 'class', '07:00', '13:00'),
      tpl('thu', 3, 'Independent study', 'general', 'study'),
      tpl('fri', 4, 'Mathematics class', 'maths', 'class', '07:00', '17:00'),
      tpl('sat', 5, 'Mathematics and ICT classes', 'general', 'class', '07:00', '15:00'),
      tpl('sun', 6, 'Paper Day', 'general', 'paper'),
    ],
    notify: { enabled: false, sessions: true, tasks: true, paperDay: true, review: true, milestones: true, leadMin: 15, time: '18:00' },
    quoteCategories: ['Discipline', 'Consistency', 'Mathematics', 'Physics', 'Science', 'Perseverance', 'Personal development'],
    showQuote: true, favourites: [], lastBackup: '',
  });
  const defaultMilestones = () => [
    ['m1', 'Foundations', '2026-12-07', '2027-02-28', 'Rebuild foundations and recover Physics.'],
    ['m2', 'Syllabus completion', '2027-03-01', '2027-04-30', 'Complete remaining syllabus content.'],
    ['m3', 'Intensive revision', '2027-05-01', '2027-06-30', 'Intensive revision and past-paper practice.'],
    ['m4', 'Final preparation', '2027-07-01', '2027-08-06', 'Final preparation and examination readiness.'],
  ].map(([id, title, start, end, description]) => ({ id, title, start, end, description, percent: 0 }));

  const state = { data: null, cfg: null, ui: {} };
  const views = {};
  const $ = (s, el = document) => el.querySelector(s);
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('alcc') : null;

  /* ---------- safe templating: every ${value} is escaped unless produced by h`` ---------- */
  class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
  const esc = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(esc).join('') : v === null || v === undefined || v === false ? '' :
    String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const h = (strings, ...vals) => new Safe(strings.reduce((out, s, i) => out + s + (i < vals.length ? esc(vals[i]) : ''), ''));

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const subjectName = id => (state.cfg.subjects.find(s => s.id === id) || {}).name || 'General / mixed';
  const subjectOptions = () => [...state.cfg.subjects.map(s => [s.id, s.name]), ['general', 'General / mixed']];
  const prioritySubjects = () => [...state.cfg.subjects].sort((a, b) => a.priority - b.priority);

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    $('#toasts').append(t);
    setTimeout(() => t.remove(), 6000);
  }

  /* ---------- saving: every change is written immediately ---------- */
  async function apply(ops) { // ops: [{store, put}|{store, del}]
    if (!ops.length) return;
    try {
      await DB.tx([...new Set(ops.map(o => o.store))], s => ops.forEach(o => o.put ? s(o.store).put(o.put) : s(o.store).delete(o.del)));
    } catch (e) {
      toast('Could not save: ' + e.message + '. Export a backup and check device storage.');
      throw e;
    }
    ops.forEach(o => {
      const rows = state.data[o.store], id = o.put ? o.put.id : o.del, i = rows.findIndex(r => r.id === id);
      if (!o.put) { if (i >= 0) rows.splice(i, 1); } else if (i >= 0) rows[i] = o.put; else rows.push(o.put);
    });
    channel && channel.postMessage('changed');
  }
  const save = (store, rec) => apply([{ store, put: rec }]);
  const remove = (store, id) => apply([{ store, del: id }]);
  const saveCfg = async patch => { const next = { ...state.cfg, ...patch }; await save('meta', next); state.cfg = next; };

  /* ---------- weeks: each week gets its own copy of the timetable ---------- */
  function templateFor(ws) {
    return state.cfg.timetable.map(t => ({ t, date: L.addDays(ws, t.day) }))
      .filter(x => x.date >= state.cfg.prepStart && x.date <= state.cfg.examDate)
      .map(({ t, date }) => ({ id: `s-${date}-${t.id}`, date, title: t.title, subject: t.subject, type: t.type, start: t.start, end: t.end, chapter: '', subtopic: '', notes: '', status: 'planned', actualMin: 0 }));
  }
  async function ensureWeek(ws) {
    if (state.data.weeks.some(w => w.id === ws)) return;
    const rows = templateFor(ws).filter(s => !state.data.sessions.some(x => x.id === s.id));
    // A week entirely outside the preparation period is not recorded, so a later date change can still fill it.
    if (!templateFor(ws).length) return;
    await apply([{ store: 'weeks', put: { id: ws } }, ...rows.map(put => ({ store: 'sessions', put }))]);
  }
  async function ensurePastWeeks() {
    const last = L.weekStart(L.today());
    for (let w = L.weekStart(state.cfg.prepStart), i = 0; w <= last && i < 120; w = L.addDays(w, 7), i++) await ensureWeek(w);
  }

  /* ---------- modal forms ---------- */
  // fields: {name,label,type,value,options,required,min,max,step,wide,hint}
  function form({ title, fields, submit = 'Save', onSubmit, extra = [] }) {
    const m = $('#modal');
    const control = f => {
      const v = f.value ?? '';
      if (f.type === 'select') return h`<select name="${f.name}">${f.options.map(([k, l]) => h`<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${l}</option>`)}</select>`;
      if (f.type === 'textarea') return h`<textarea name="${f.name}" rows="3" ${f.required ? 'required' : ''}>${v}</textarea>`;
      const t = f.type || 'text';
      return h`<input name="${f.name}" type="${t}" value="${v}" ${f.required ? 'required' : ''} ${f.min !== undefined ? h`min="${f.min}"` : ''} ${f.max !== undefined ? h`max="${f.max}"` : ''} ${t === 'number' ? h`step="${f.step || 'any'}" inputmode="decimal"` : ''}>`;
    };
    m.innerHTML = h`<form novalidate><div class="row between"><h2>${title}</h2><button type="button" data-x aria-label="Close">✕</button></div>
      <div class="cols">${fields.map(f => f.type === 'checkbox'
        ? h`<label class="chk wide"><input type="checkbox" name="${f.name}" ${f.value ? 'checked' : ''}> ${f.label}</label>`
        : h`<label class="f ${f.wide || f.type === 'textarea' ? 'wide' : ''}">${f.label}${f.required ? ' *' : ''}${control(f)}${f.hint ? h`<span class="small">${f.hint}</span>` : ''}</label>`)}</div>
      <div class="err" role="alert"></div>
      <div class="row between"><div class="row">${extra.map((x, i) => h`<button type="button" class="${x.danger ? 'danger' : ''}" data-extra="${i}">${x.label}</button>`)}</div>
      <button class="primary">${submit}</button></div></form>`.s;
    const el = $('form', m);
    $('[data-x]', m).onclick = () => m.close();
    extra.forEach((x, i) => { $(`[data-extra="${i}"]`, m).onclick = async () => { m.close(); await x.run(); }; });
    let busy = false;
    el.onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      const out = {};
      let error = '';
      for (const f of fields) {
        const input = el.elements[f.name];
        if (f.type === 'checkbox') { out[f.name] = input.checked; continue; }
        const raw = input.value.trim();
        if (input.validity.badInput) error ||= `${f.label}: enter a valid value.`;
        else if (f.required && !raw) error ||= `${f.label} is required.`;
        if (f.type === 'number') {
          const n = raw === '' ? 0 : Number(raw);
          if (!Number.isFinite(n)) error ||= `${f.label} must be a number.`;
          else if (f.min !== undefined && n < f.min) error ||= `${f.label} must be at least ${f.min}.`;
          else if (f.max !== undefined && n > f.max) error ||= `${f.label} must be at most ${f.max}.`;
          out[f.name] = n;
        } else out[f.name] = raw;
      }
      busy = true;
      try {
        if (!error) error = await onSubmit(out);
        if (error) $('.err', m).textContent = error;
        else { m.close(); render(); }
      } finally { busy = false; }
    };
    if (!m.open) m.showModal();
  }
  function confirmBox(title, message, action = 'Confirm', typed = '') {
    return new Promise(resolve => {
      const m = $('#modal');
      m.innerHTML = h`<h2>${title}</h2><p>${message}</p>${typed ? h`<label class="f">Type ${typed} to confirm<input id="typed" autocomplete="off"></label>` : ''}
        <div class="row between"><button data-no>Cancel</button><button class="primary" data-yes ${typed ? 'disabled' : ''}>${action}</button></div>`.s;
      let answer = false;
      if (typed) $('#typed', m).oninput = e => { $('[data-yes]', m).disabled = e.target.value !== typed; };
      $('[data-no]', m).onclick = () => m.close();
      $('[data-yes]', m).onclick = () => { answer = true; m.close(); };
      // A "close" event queued by a previous dialog can arrive after this one opens; ignore it.
      const done = () => { if (m.open) return; m.removeEventListener('close', done); resolve(answer); };
      m.addEventListener('close', done);
      if (!m.open) m.showModal();
    });
  }

  /* ---------- routing ---------- */
  const route = () => { const r = location.hash.slice(2); return SECTIONS.some(s => s[0] === r) ? r : 'dashboard'; };
  let renderSeq = 0;
  async function render() {
    const seq = ++renderSeq, name = route(), main = $('#main');
    const nav = ([id, label, icon], short) => h`<a href="#/${id}" class="${id === name ? 'active' : ''}" title="${label}"><span class="ico">${icon}</span><span class="lbl">${short || label}</span></a>`;
    $('#sidebar').innerHTML = h`<div class="brand"><span class="lbl">A/L COMMAND 2027</span><button class="sm collapse" data-act="collapse" aria-label="Collapse sidebar">☰</button></div>${SECTIONS.map(s => nav(s))}`.s;
    $('#bottombar').innerHTML = h`${[[0, 'Home'], [2, 'Planner'], [3, 'Missions'], [7, 'Papers']].map(([i, l]) => nav(SECTIONS[i], l))}<button data-act="drawer"><span class="ico">☰</span>More</button>`.s;
    const view = views[name];
    if (view.before) await view.before();
    if (seq !== renderSeq) return;
    const y = window.scrollY, focused = document.activeElement && document.activeElement.dataset.filter;
    main.innerHTML = hud().s + view.html().s;
    if (view.after) view.after(main);
    window.scrollTo(0, y);
    if (focused) { const f = main.querySelector(`[data-filter="${focused}"]`); if (f) { f.focus(); if (f.type === 'search') f.setSelectionRange(f.value.length, f.value.length); } }
    document.title = SECTIONS.find(s => s[0] === name)[1] + ' · A/L Command Centre';
  }

  const hud = () => {
    const d = state.data, b = state.cfg.lastBackup, days = b ? L.diffDays(L.iso(new Date(b)), L.today()) : null;
    const logged = d.tasks.length + d.chapters.length + d.papers.length + d.sessions.filter(s => s.status !== 'planned').length;
    return h`<div class="hud"><span class="ok">● System online</span><span class="hide-s">Storage <b>Local · auto-save</b></span><span class="hide-s">Logged <b>${logged}</b></span>
      <span class="${b && days < 8 ? 'ok' : 'warn'}">Backup <b>${b ? (days <= 0 ? 'today' : days + ' d ago') : 'none yet'}</b></span><span class="clk"><b id="hudclock">${clockText()}</b></span></div>`;
  };
  const clockText = () => new Date().toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const actions = {
    collapse() { document.body.classList.toggle('collapsed'); localStorage.setItem('alcc-collapsed', document.body.classList.contains('collapsed') ? '1' : ''); render(); },
    drawer() { document.body.classList.toggle('drawer'); },
  };

  function applyTheme() { document.documentElement.dataset.theme = state.cfg.theme; }

  async function load() {
    const data = await DB.loadAll();
    let cfg = data.meta.find(m => m.id === 'settings');
    if (!cfg) { // first run only: preload configuration and milestones, never any progress
      cfg = defaultSettings();
      const ms = defaultMilestones();
      await DB.tx(['meta', 'milestones'], s => { s('meta').put(cfg); ms.forEach(m => s('milestones').put(m)); });
      data.meta.push(cfg); data.milestones = ms;
    }
    state.data = data;
    state.cfg = { ...defaultSettings(), ...cfg, notify: { ...defaultSettings().notify, ...cfg.notify } };
    applyTheme();
    await ensurePastWeeks();
  }

  /* ---------- reminders (only while the app is open or in a background tab) ---------- */
  async function notify(key, text) {
    const k = 'alcc-n-' + key;
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, '1');
    toast(text);
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
        if (reg) await reg.showNotification('A/L Command Centre', { body: text, icon: 'assets/icon-192.png', tag: key });
        else new Notification('A/L Command Centre', { body: text });
      } catch (e) { console.warn(e); }
    }
  }
  function checkReminders() {
    const n = state.cfg.notify;
    if (!n.enabled) return;
    const now = new Date(), day = L.today(), mins = now.getHours() * 60 + now.getMinutes();
    if (n.sessions) state.data.sessions.filter(s => s.date === day && s.start && s.status === 'planned').forEach(s => {
      const wait = L.toMin(s.start) - mins;
      if (wait >= 0 && wait <= n.leadMin) notify(`s-${s.id}-${s.start}`, `${s.title} starts at ${s.start}.`);
    });
    if (mins < L.toMin(n.time || '18:00')) return;
    const open = state.data.tasks.filter(t => L.isOpen(t) && t.date <= day);
    if (n.tasks && open.length) notify('t-' + day, `${open.length} task(s) still pending.`);
    if (n.paperDay && L.dow(day) === 5) notify('p-' + day, 'Tomorrow is Paper Day. Choose your paper.');
    if (n.review && L.dow(day) === 6) notify('r-' + day, 'Time for your weekly review.');
    if (n.milestones) state.data.milestones.filter(m => m.percent < 100).forEach(m => {
      const left = L.diffDays(day, m.end);
      if (left >= 0 && left <= 7) notify(`m-${m.id}-${day}`, `Milestone "${m.title}" is due in ${left} day(s).`);
    });
  }

  async function boot() {
    try {
      await DB.open();
      await load();
    } catch (e) {
      $('#main').textContent = 'Storage could not be opened (' + e.message + '). Private or incognito mode may block it. Open the app in a normal browser window.';
      return;
    }
    if (localStorage.getItem('alcc-collapsed')) document.body.classList.add('collapsed');
    document.addEventListener('click', async e => {
      if (e.target.closest('#sidebar a')) document.body.classList.remove('drawer');
      const b = e.target.closest('[data-act]');
      if (b && actions[b.dataset.act]) { e.preventDefault(); await actions[b.dataset.act](b.dataset.id, b); }
    });
    document.addEventListener('change', async e => {
      const f = e.target.dataset.filter;
      // Ignore half-typed years in date filters so typing is not interrupted.
      if (f && e.target.type === 'date' && e.target.value && e.target.value < '2000') return;
      if (f && e.target.type !== 'search') { state.ui[f] = e.target.value; await render(); }
    });
    document.addEventListener('input', e => {
      if (e.target.dataset.filter && e.target.type === 'search') { state.ui[e.target.dataset.filter] = e.target.value; render(); }
    });
    document.addEventListener('pointermove', e => {
      const c = e.target.closest && e.target.closest('.card');
      if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }
    }, { passive: true });
    window.addEventListener('hashchange', () => { document.body.classList.remove('drawer'); window.scrollTo(0, 0); render(); });
    let width = window.innerWidth, timer;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (window.innerWidth !== width) { width = window.innerWidth; render(); } }, 200); });
    if (channel) channel.onmessage = async () => { await load(); if (!$('#modal').open) render(); };
    await render();
    let day = L.today();
    setInterval(async () => {
      if (views[route()].tick) views[route()].tick();
      const hc = $('#hudclock'); if (hc) hc.textContent = clockText();
      if (L.today() !== day && !$('#modal').open) { day = L.today(); await ensurePastWeeks(); render(); }
    }, 1000);
    setInterval(checkReminders, 30000);
    checkReminders();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('service-worker.js').catch(e => console.warn('Offline setup failed', e));
  }

  return { SECTIONS, TYPES, DAYS, state, views, actions, $, h, uid, subjectName, subjectOptions, prioritySubjects, toast, apply, save, remove, saveCfg, templateFor, ensureWeek, ensurePastWeeks, form, confirmBox, render, route, load, applyTheme, defaultSettings, defaultMilestones, boot, checkReminders };
})();
