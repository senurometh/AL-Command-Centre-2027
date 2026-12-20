/* views.js – the twelve sections and their actions */
(() => {
  const { SECTIONS, TYPES, DAYS, state, views, actions, $, h, uid, subjectName, subjectOptions, prioritySubjects, toast, apply, save, remove, saveCfg, ensureWeek, form, confirmBox, render } = App;
  const D = () => state.data, C = () => state.cfg, ui = state.ui;
  const R = L.round;
  const hrs = min => R(min / 60) + ' h';
  const short = d => L.fmt(d, { day: 'numeric', month: 'short' });
  const wd = d => L.fmt(d, { weekday: 'short' });
  const opts = (list, cur) => list.map(([k, l]) => h`<option value="${k}" ${k === cur ? 'selected' : ''}>${l}</option>`);
  const filter = (name, label, list, fallback = '') => h`<label class="f">${label}<select data-filter="${name}">${opts(list, ui[name] ?? fallback)}</select></label>`;
  const dateFilter = (name, label, value) => h`<label class="f">${label}<input type="date" data-filter="${name}" value="${value}"></label>`;
  const bar = (p, good) => h`<div class="bar" role="progressbar" aria-valuenow="${p || 0}" aria-valuemin="0" aria-valuemax="100"><i class="${good ? 'g' : ''}" style="width:${p || 0}%"></i></div>`;
  const stat = (label, value, sub) => h`<div class="card stat"><span>${label}</span><b>${value}</b>${sub ? h`<span class="small">${sub}</span>` : ''}</div>`;
  const head = (title, buttons) => h`<div class="head"><h1>${title}</h1><div class="row">${buttons}</div></div>`;
  const btn = (act, label, id = '', cls = '') => h`<button class="${cls}" data-act="${act}" data-id="${id}">${label}</button>`;
  const empty = msg => h`<div class="empty">${msg}</div>`;
  const card = (title, body) => h`<section class="card"><h2>${title}</h2>${body}</section>`;
  const chartBox = (id, title, note) => h`<section class="card"><h2>${title}</h2><div class="chart" id="${id}"></div><p class="small muted">${note}</p></section>`;
  const table = (cols, rows) => h`<div class="table"><table><thead><tr>${cols.map(c => h`<th>${c}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const log = () => L.studyLog(D(), C());
  const bySession = (a, b) => a.date.localeCompare(b.date) || (a.start || '99').localeCompare(b.start || '99');
  const find = (store, id) => D()[store].find(x => x.id === id);
  const del = async (store, id, what) => { if (await confirmBox('Delete ' + what + '?', 'This cannot be undone.', 'Delete')) { await remove(store, id); render(); } };
  const chaptersOf = s => D().chapters.filter(c => c.subject === s).sort((a, b) => a.order - b.order);

  /* ================= countdown ================= */
  const examMoment = () => { const d = L.parse(C().examDate), [hh, mm] = (C().examTime || '00:00').split(':'); d.setHours(+hh, +mm, 0, 0); return d; };
  const timeLeft = () => { const s = Math.max(0, Math.floor((examMoment() - new Date()) / 1000)); return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 }; };
  const countdown = () => {
    const t = timeLeft();
    return h`<div class="count" id="count">${[['d', 'days'], ['h', 'hours'], ['m', 'minutes'], ['s', 'seconds']].map(([k, l]) => h`<div><b data-u="${k}">${t[k]}</b>${l}</div>`)}</div>
      <p class="muted">Examination: ${L.fmt(C().examDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, counting to ${C().examTime}</p>`;
  };
  const tick = () => {
    const t = timeLeft();
    document.querySelectorAll('#count [data-u]').forEach(e => { e.textContent = t[e.dataset.u]; });
    const c = $('#clock'); if (c) c.textContent = new Date().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };
  const prepWeek = () => {
    const now = L.today(), start = C().prepStart;
    if (now < start) return `Starts in ${L.diffDays(now, start)} day(s)`;
    if (now > C().examDate) return 'Examination period';
    const total = Math.floor(L.diffDays(L.weekStart(start), C().examDate) / 7) + 1;
    return `Week ${Math.floor(L.diffDays(L.weekStart(start), now) / 7) + 1} of ${total}`;
  };
  const milestones = () => [...D().milestones].sort((a, b) => a.start.localeCompare(b.start));
  const currentMilestone = () => { const n = L.today(); return milestones().find(m => m.start <= n && m.end >= n) || milestones().find(m => m.start > n) || null; };
  const timeline = edit => milestones().length ? h`<div class="timeline">${milestones().map(m => {
    const n = L.today(), cls = m.percent >= 100 ? 'done' : m.start <= n && m.end >= n ? 'now' : '';
    return h`<div class="${cls}"><b>${m.title}</b><div class="small muted">${short(m.start)} – ${L.fmt(m.end)}</div><p class="small">${m.description}</p>${bar(m.percent, m.percent >= 100)}<div class="row between small"><span>${m.percent}%${m.end < n && m.percent < 100 ? h` <span class="tag r">Past deadline</span>` : ''}</span>${edit ? btn('milestoneEdit', 'Edit', m.id, 'sm') : ''}</div></div>`;
  })}</div>` : empty('No milestones. Add one to build your timeline.');

  function milestoneForm(m) {
    form({
      title: m ? 'Edit milestone' : 'Add milestone',
      fields: [
        { name: 'title', label: 'Title', value: m?.title, required: true, wide: true },
        { name: 'description', label: 'Description', type: 'textarea', value: m?.description },
        { name: 'start', label: 'Start date', type: 'date', value: m?.start || L.today(), required: true },
        { name: 'end', label: 'Deadline', type: 'date', value: m?.end || L.today(), required: true },
        { name: 'percent', label: 'Completion %', type: 'number', min: 0, max: 100, value: m?.percent || 0 },
      ],
      extra: m ? [{ label: 'Delete', danger: true, run: () => del('milestones', m.id, 'milestone') }] : [],
      onSubmit: async v => { if (v.end < v.start) return 'The deadline cannot be before the start date.'; await save('milestones', { ...m, ...v, id: m?.id || uid() }); },
    });
  }
  actions.milestoneAdd = () => milestoneForm();
  actions.milestoneEdit = id => milestoneForm(find('milestones', id));
  views.countdown = {
    tick,
    html: () => {
      const total = Math.max(1, L.diffDays(C().prepStart, C().examDate)), gone = Math.min(total, Math.max(0, L.diffDays(C().prepStart, L.today())));
      return h`${head('Mission Countdown', btn('milestoneAdd', '+ Milestone'))}
        <section class="card">${countdown()}<h3>Preparation time used: ${L.pct(gone, total)}%</h3>${bar(L.pct(gone, total))}<p class="small muted">${prepWeek()}</p></section>
        ${card('Milestone timeline', timeline(true))}`;
    },
  };

  /* ================= sessions ================= */
  const sessionTag = s => ({ completed: h`<span class="tag g">Completed</span>`, partial: h`<span class="tag a">Partial</span>`, missed: h`<span class="tag r">Missed</span>` }[s.status]
    || (s.date < L.today() ? h`<span class="tag a">Not recorded</span>` : h`<span class="tag c">Planned</span>`));
  const times = s => s.start ? `${s.start}–${s.end}` : 'Any time';
  const sessionRow = s => h`<div class="item ${s.status}"><div class="row between"><div><div class="title">${s.title}</div><div class="small muted">${wd(s.date)} ${short(s.date)} · ${times(s)} · ${subjectName(s.subject)} · ${TYPES[s.type] || s.type}${s.chapter ? ' · ' + s.chapter : ''}${s.subtopic ? ' › ' + s.subtopic : ''}${s.actualMin ? ' · studied ' + hrs(s.actualMin) : ''}</div>${s.notes ? h`<div class="small">${s.notes}</div>` : ''}</div>
    <div class="row">${sessionTag(s)}${btn('sessionEdit', 'Edit / record', s.id, 'sm')}</div></div></div>`;

  function sessionForm(s, date) {
    const names = D().chapters.map(c => c.name);
    form({
      title: s ? 'Edit session' : 'Add study session',
      fields: [
        { name: 'title', label: 'Title', value: s?.title, required: true, wide: true },
        { name: 'date', label: 'Date (change to reschedule)', type: 'date', value: s?.date || date || L.today(), required: true },
        { name: 'type', label: 'Activity type', type: 'select', value: s?.type || 'study', options: Object.entries(TYPES).filter(([k]) => k !== 'task') },
        { name: 'subject', label: 'Subject', type: 'select', value: s?.subject || prioritySubjects()[0].id, options: subjectOptions() },
        { name: 'chapter', label: 'Chapter', value: s?.chapter, hint: names.length ? 'e.g. ' + names.slice(0, 3).join(', ') : '' },
        { name: 'subtopic', label: 'Subtopic', value: s?.subtopic },
        { name: 'start', label: 'Start time', type: 'time', value: s?.start },
        { name: 'end', label: 'End time', type: 'time', value: s?.end },
        { name: 'status', label: 'Status', type: 'select', value: s?.status || 'planned', options: [['planned', 'Planned'], ['completed', 'Completed'], ['partial', 'Partially completed'], ['missed', 'Missed']] },
        { name: 'actualMin', label: 'Minutes actually studied', type: 'number', min: 0, max: 1440, value: s?.actualMin || '', hint: 'Left blank on a completed session = planned length' },
        { name: 'notes', label: 'Session notes', type: 'textarea', value: s?.notes },
      ],
      extra: s ? [{ label: 'Delete', danger: true, run: () => del('sessions', s.id, 'session') }] : [],
      onSubmit: async v => {
        if (!!v.start !== !!v.end) return 'Give both a start and an end time, or neither.';
        if (v.start && v.end <= v.start) return 'End time must be after start time.';
        if (v.status !== 'planned' && v.date > L.today()) return 'A future session can only be "Planned".';
        if (v.status === 'completed' && !v.actualMin) v.actualMin = L.plannedMin(v);
        if ((v.status === 'completed' || v.status === 'partial') && !v.actualMin) return 'Enter the minutes actually studied.';
        if (v.status === 'planned' || v.status === 'missed') v.actualMin = 0;
        await ensureWeek(L.weekStart(v.date));
        await save('sessions', { ...s, ...v, id: s?.id || uid() });
      },
    });
  }
  actions.sessionAdd = date => sessionForm(null, date);
  actions.sessionEdit = id => sessionForm(find('sessions', id));

  /* ================= planner ================= */
  const plan = () => ({ view: ui.pview || 'week', date: ui.pdate || (L.today() < C().prepStart ? C().prepStart : L.today()) });
  actions.pview = v => { ui.pview = v; render(); };
  actions.pshift = dir => {
    const { view, date } = plan();
    if (view === 'month') { const d = L.parse(date); d.setDate(1); d.setMonth(d.getMonth() + +dir); ui.pdate = L.iso(d); }
    else ui.pdate = L.addDays(date, +dir * (view === 'week' ? 7 : 1));
    render();
  };
  actions.pjump = date => { ui.pdate = date; ui.pview = 'day'; render(); };
  actions.ptoday = () => { ui.pdate = L.today(); render(); };
  const weekSessions = ws => D().sessions.filter(s => s.date >= ws && s.date <= L.addDays(ws, 6));
  actions.copyWeek = async () => {
    const ws = L.weekStart(plan().date), prev = L.addDays(ws, -7);
    await ensureWeek(prev);
    const source = weekSessions(prev);
    if (!source.length) return toast('The previous week has no sessions to copy.');
    if (!await confirmBox('Copy previous week?', `This replaces the ${weekSessions(ws).length} session(s) in the week of ${short(ws)}, including any recorded study time, with ${source.length} unrecorded copies.`, 'Replace')) return;
    await apply([
      { store: 'weeks', put: { id: ws } },
      ...weekSessions(ws).map(s => ({ store: 'sessions', del: s.id })),
      ...source.map(s => ({ store: 'sessions', put: { ...s, id: uid(), date: L.addDays(s.date, 7), status: 'planned', actualMin: 0 } })),
    ]);
    render();
  };
  actions.resetWeek = async () => {
    const ws = L.weekStart(plan().date);
    if (!await confirmBox('Reset this week?', `All sessions and recorded study time for the week of ${short(ws)} will be deleted and the fixed timetable restored. Other weeks are not affected.`, 'Reset week')) return;
    const mine = new Set(weekSessions(ws).map(s => s.id));
    // A session moved to another week keeps its id, so never reuse an id that lives elsewhere.
    const fresh = App.templateFor(ws).map(s => D().sessions.some(x => x.id === s.id && !mine.has(x.id)) ? { ...s, id: uid() } : s);
    await apply([...[...mine].map(id => ({ store: 'sessions', del: id })), ...fresh.map(put => ({ store: 'sessions', put })), { store: 'weeks', put: { id: ws } }]);
    render();
  };
  views.planner = {
    before: async () => { const { view, date } = plan(); if (view !== 'month') await ensureWeek(L.weekStart(date)); },
    html: () => {
      const { view, date } = plan(), ws = L.weekStart(date), now = L.today();
      let body, label;
      if (view === 'week') {
        label = `${short(ws)} – ${L.fmt(L.addDays(ws, 6))}`;
        const ses = weekSessions(ws);
        body = h`<p class="muted">Planned ${hrs(L.sum(ses, L.plannedMin))} in timed sessions · recorded ${hrs(L.sum(ses, s => s.actualMin))}</p><div class="week">${L.weekDays(ws).map((d, i) => h`<div class="day ${d === now ? 'today' : ''}"><div class="row between"><b>${DAYS[i].slice(0, 3)} ${short(d)}</b>${btn('sessionAdd', '+', d, 'sm')}</div>
          ${ses.filter(s => s.date === d).sort(bySession).map(s => h`<button class="item ${s.status}" data-act="sessionEdit" data-id="${s.id}"><span class="title">${s.title}</span><br><span class="muted">${times(s)} · ${subjectName(s.subject)}</span><br>${sessionTag(s)}</button>`)}</div>`)}</div>`;
      } else if (view === 'day') {
        label = L.fmt(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        const ses = D().sessions.filter(s => s.date === date).sort(bySession);
        body = h`${btn('sessionAdd', '+ Session on this day', date, 'mb primary')}${ses.length ? ses.map(sessionRow) : empty('No sessions on this day.')}`;
      } else {
        label = L.fmt(date, { month: 'long', year: 'numeric' });
        const first = date.slice(0, 8) + '01', start = L.weekStart(first);
        const days = L.range(start, L.addDays(start, 41)).filter((d, i) => i < 35 || d.slice(0, 7) === date.slice(0, 7) || L.weekStart(d).slice(0, 7) === date.slice(0, 7));
        body = h`<div class="month">${DAYS.map(d => h`<div class="small muted">${d.slice(0, 3)}</div>`)}${days.map(d => {
          // Weeks not yet opened show the fixed timetable as a preview without saving it.
          const saved = D().weeks.some(w => w.id === L.weekStart(d));
          const ses = (saved ? D().sessions : [...D().sessions, ...App.templateFor(L.weekStart(d))]).filter(s => s.date === d);
          const done = L.sum(ses, s => s.actualMin);
          return h`<button class="mday ${d.slice(0, 7) !== date.slice(0, 7) ? 'out' : ''} ${d === now ? 'today' : ''}" data-act="pjump" data-id="${d}"><b>${+d.slice(8)}</b><br>${ses.length ? h`${ses.length} session${ses.length > 1 ? 's' : ''}` : ''}${done ? h`<br><span class="tag g">${hrs(done)}</span>` : ''}</button>`;
        })}</div>`;
      }
      return h`${head('Weekly Planner', [btn('sessionAdd', '+ Session', view === 'day' ? date : '', 'primary'), view === 'week' ? [btn('copyWeek', 'Copy previous week'), btn('resetWeek', 'Reset week', '', 'danger')] : ''])}
        <div class="row mb">${['week', 'day', 'month'].map(v => btn('pview', v[0].toUpperCase() + v.slice(1), v, v === view ? 'primary' : ''))}${btn('pshift', '‹ Previous', -1)}${btn('ptoday', 'Today')}${btn('pshift', 'Next ›', 1)}<b>${label}</b></div>${body}`;
    },
  };

  /* ================= tasks ================= */
  const TSTATUS = { pending: 'Pending', in_progress: 'In progress', completed: 'Completed', partial: 'Partially completed', missed: 'Missed' };
  function taskForm(t, date) {
    const past = t && t.date < L.today();
    form({
      title: t ? 'Edit task' : 'Add task',
      fields: [
        { name: 'title', label: 'Task title', value: t?.title, required: true, wide: true },
        { name: 'subject', label: 'Subject', type: 'select', value: t?.subject || prioritySubjects()[0].id, options: subjectOptions() },
        { name: 'topic', label: 'Chapter or topic', value: t?.topic },
        { name: 'priority', label: 'Priority', type: 'select', value: t?.priority || 'medium', options: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']] },
        { name: 'status', label: 'Status', type: 'select', value: t?.status || 'pending', options: Object.entries(TSTATUS) },
        ...(past || t?.carriedTo ? [] : [{ name: 'date', label: 'Mission day', type: 'date', value: t?.date || date || L.today(), required: true }]),
        { name: 'deadline', label: 'Deadline', type: 'date', value: t?.deadline || date || t?.date || L.today() },
        { name: 'estMin', label: 'Estimated minutes', type: 'number', min: 0, max: 1440, value: t?.estMin || '' },
        { name: 'actualMin', label: 'Actual minutes spent', type: 'number', min: 0, max: 1440, value: t?.actualMin || '' },
        { name: 'countTime', label: 'Count this time in study hours (untick if already recorded on a planner session)', type: 'checkbox', value: t ? t.countTime !== false : true },
        { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: t?.notes },
      ],
      extra: t ? [{ label: 'Delete', danger: true, run: () => actions.taskDelete(t.id) }] : [],
      onSubmit: async v => {
        const rec = { carriedTo: '', carriedFrom: '', created: Date.now(), date: t?.date, ...t, ...v, id: t?.id || uid() };
        if (t?.carriedTo && v.status === 'completed') return 'This task was carried forward. Complete the newer copy instead.';
        if (rec.date > L.today() && (v.status === 'completed' || v.actualMin)) return 'A future task cannot have completion or time yet.';
        await save('tasks', rec);
        ui.mdate = rec.date;
      },
    });
  }
  actions.taskAdd = date => taskForm(null, date);
  actions.taskEdit = id => taskForm(find('tasks', id));
  actions.taskDelete = async id => {
    if (!await confirmBox('Delete task?', 'This removes it from its day\'s history and cannot be undone.', 'Delete')) return;
    // If this was a carried-forward copy, the original becomes open again.
    await apply([{ store: 'tasks', del: id }, ...D().tasks.filter(t => t.carriedTo === id).map(t => ({ store: 'tasks', put: { ...t, carriedTo: '' } }))]);
    render();
  };
  actions.taskDone = async id => {
    const t = find('tasks', id);
    if (t.carriedTo) return;
    if (t.date > L.today()) return toast('This task is set for a future day.');
    await save('tasks', { ...t, status: t.status === 'completed' ? 'pending' : 'completed' });
    render();
  };
  // The original stays on its day as unfinished; a linked copy is created on the new day.
  async function carry(tasks, to) {
    const ops = [];
    tasks.filter(t => L.isOpen(t) && t.date < to).forEach(t => {
      const id = uid();
      ops.push({ store: 'tasks', put: { ...t, carriedTo: id, status: t.status === 'partial' ? 'partial' : 'missed' } });
      ops.push({ store: 'tasks', put: { ...t, id, carriedFrom: t.id, carriedTo: '', date: to, deadline: t.deadline && t.deadline > to ? t.deadline : to, status: 'pending', actualMin: 0, estMin: t.estMin, created: Date.now() } });
    });
    await apply(ops);
    return ops.length / 2;
  }
  actions.taskCarry = id => {
    const t = find('tasks', id), next = L.addDays(t.date, 1), dflt = next > L.today() ? next : L.today();
    form({
      title: 'Carry task forward', submit: 'Carry forward',
      fields: [{ name: 'to', label: 'New day', type: 'date', value: dflt, required: true }],
      onSubmit: async v => { if (v.to <= t.date || v.to < L.today()) return 'Choose a day after the original, today or later.'; await carry([t], v.to); },
    });
  };
  actions.carryAll = async () => {
    const list = D().tasks.filter(t => L.isOpen(t) && t.date < L.today());
    if (!list.length) return toast('No unfinished past tasks to carry.');
    if (await confirmBox('Carry unfinished tasks?', `${list.length} unfinished task(s) from earlier days will be copied to today. Their original days keep them as unfinished.`, 'Carry forward')) { await carry(list, L.today()); ui.mdate = L.today(); ui.mview = 'day'; render(); }
  };
  const taskRow = t => {
    const od = L.isOverdue(t);
    return h`<div class="item ${od ? 'overdue' : t.status}"><div class="row between"><div><div class="title">${t.title}</div>
      <div class="small muted">${subjectName(t.subject)}${t.topic ? ' · ' + t.topic : ''} · day ${short(t.date)}${t.deadline ? ' · due ' + short(t.deadline) : ''} · est ${t.estMin} min · actual ${t.actualMin} min</div>${t.notes ? h`<div class="small">${t.notes}</div>` : ''}
      <div class="row"><span class="tag ${t.priority === 'high' ? 'r' : t.priority === 'medium' ? 'a' : ''}">${t.priority} priority</span><span class="tag ${t.status === 'completed' ? 'g' : t.status === 'missed' ? 'r' : 'a'}">${TSTATUS[t.status]}</span>${od ? h`<span class="tag r">Overdue</span>` : ''}${t.carriedTo ? h`<span class="tag">Carried forward</span>` : ''}${t.carriedFrom ? h`<span class="tag c">Carried in</span>` : ''}</div></div>
      <div class="row">${t.carriedTo || t.date > L.today() ? '' : btn('taskDone', t.status === 'completed' ? 'Undo' : '✓ Complete', t.id, 'sm')}${L.isOpen(t) ? btn('taskCarry', 'Carry →', t.id, 'sm') : ''}${btn('taskEdit', 'Edit', t.id, 'sm')}${btn('taskDelete', 'Delete', t.id, 'sm danger')}</div></div></div>`;
  };
  actions.mshift = n => { ui.mdate = L.addDays(ui.mdate || L.today(), +n); render(); };
  actions.mtoday = () => { ui.mdate = L.today(); render(); };
  views.missions = {
    html: () => {
      const day = ui.mdate || L.today(), view = ui.mview || 'day';
      const dayTasks = D().tasks.filter(t => t.date === day), p = L.score(dayTasks, C().weights);
      const done = dayTasks.filter(t => t.status === 'completed').length;
      const q = (ui.msearch || '').toLowerCase();
      let list = view === 'day' ? dayTasks : view === 'overdue' ? D().tasks.filter(t => L.isOverdue(t)) : view === 'completed' ? D().tasks.filter(t => t.status === 'completed') : [...D().tasks];
      list = list.filter(t => (!ui.msubject || t.subject === ui.msubject) && (!ui.mpriority || t.priority === ui.mpriority) && (!q || [t.title, t.topic, t.notes].join(' ').toLowerCase().includes(q)))
        .sort((a, b) => b.date.localeCompare(a.date) || C().weights[b.priority] - C().weights[a.priority]);
      return h`${head('Daily Mission Control', [btn('taskAdd', '+ Task', day, 'primary'), btn('carryAll', 'Carry unfinished to today')])}
        <div class="row mb">${btn('mshift', '‹', -1)}<input type="date" data-filter="mdate" value="${day}" style="width:auto" aria-label="Mission day">${btn('mshift', '›', 1)}${btn('mtoday', 'Today')}</div>
        <div class="grid stats">${stat('Mission score', p === null ? '—' : p + '%', L.rating(p))}${stat('Completed', done)}${stat('Remaining', dayTasks.length - done)}${stat('Study time this day', hrs(L.minutes(log(), day, day)), C().dailyTarget ? `target ${C().dailyTarget} h` : 'no daily target set')}</div>
        ${bar(p, p >= 85)}<p class="small muted">Score = weight of completed tasks ÷ weight of all tasks set for the day (high ${C().weights.high}, medium ${C().weights.medium}, low ${C().weights.low}).</p>
        <div class="filters">${filter('mview', 'Show', [['day', 'Selected day'], ['all', 'All tasks'], ['overdue', 'Overdue'], ['completed', 'Completed']], 'day')}${filter('msubject', 'Subject', [['', 'All'], ...subjectOptions()])}${filter('mpriority', 'Priority', [['', 'All'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']])}
        <label class="f">Search<input type="search" data-filter="msearch" value="${ui.msearch || ''}"></label></div>
        ${list.length ? [list.slice(0, 200).map(taskRow), list.length > 200 ? h`<p class="muted">Showing the first 200. Narrow with search or filters.</p>` : ''] : empty('No tasks match. Add your first mission.')}`;
    },
  };

  /* ================= dashboard ================= */
  const quotePool = () => App.allQuotes().filter(q => C().quoteCategories.includes(q.category));
  // Walks through every enabled quote before any repeats.
  const dailyQuote = () => { const p = quotePool(); if (!p.length) return null; const n = L.diffDays('2026-01-01', L.today()); return p[((n * 1) % p.length + p.length) % p.length]; };
  const latestResult = s => [
    ...D().papers.filter(p => p.subject === s).map(p => ({ date: p.date, text: `${L.paperPct(p)}% · ${p.name}` })),
    ...chaptersOf(s).flatMap(c => c.assessments.map(a => ({ date: a.date, text: `${a.mark}% · ${a.name || c.name}` }))),
  ].sort(L.byDate).pop();
  const currentChapter = s => {
    const list = chaptersOf(s.id);
    return list.find(c => c.id === s.currentChapter) || list.find(c => ['learning', 'practising'].includes(L.status(c, C()))) || null;
  };
  const coreData = () => ({ overall: L.overall(D().chapters, C().subjects), subjects: prioritySubjects().map(x => ({ id: x.id, name: x.name, pct: L.syllabus(chaptersOf(x.id)) })) });
  const activity = () => [
    ...D().tasks.filter(t => t.status === 'completed').map(t => ({ date: t.date, icon: '✓', text: `Task completed: ${t.title}` })),
    ...D().sessions.filter(s => s.status === 'completed' || s.status === 'partial').map(s => ({ date: s.date, icon: '▣', text: `${s.status === 'partial' ? 'Partly completed' : 'Completed'}: ${s.title} · ${hrs(s.actualMin)}` })),
    ...D().papers.map(p => ({ date: p.date, icon: '✎', text: `Paper: ${p.name} · ${L.paperPct(p)}%` })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  views.dashboard = {
    tick,
    after: () => { const el = $('#core'); if (el) Core.mount(el, coreData()); },
    html: () => {
      const now = L.today(), ws = L.weekStart(now), lg = log(), month = now.slice(0, 7);
      const monthMin = L.sum(lg.filter(e => e.date.slice(0, 7) === month && e.date <= now), e => e.min);
      const from = now < C().prepStart ? null : C().prepStart;
      const since = lg.map(e => e.date).sort()[0];
      const first = from && since ? (since < from ? since : from) : since;
      const dailyAvg = first ? L.minutes(lg, first, now) / (L.diffDays(first, now) + 1) : 0;
      const week = L.weekSummary(D(), C(), ws);
      const todays = D().tasks.filter(t => t.date === now), p = L.score(todays, C().weights);
      const sessions = D().sessions.filter(s => s.date === now).sort(bySession);
      const upcoming = D().sessions.filter(s => s.date > now && s.status === 'planned').sort(bySession).slice(0, 5);
      const overdue = D().tasks.filter(t => L.isOverdue(t));
      const overall = L.overall(D().chapters, C().subjects), m = currentMilestone(), q = dailyQuote();
const ringColors = ['var(--cyan)', 'var(--blue)', 'var(--violet)'], subs = prioritySubjects();
      const coreLabel = `Neural core. Overall syllabus completion ${overall === null ? 'not started' : overall + ' percent'}. ` + subs.map(x => `${x.name} ${L.syllabus(chaptersOf(x.id)) ?? 0} percent`).join(', ') + '.';
      return h`<div class="head"><h1>Mission status</h1></div>
        <section class="card hero"><div class="scan" aria-hidden="true"></div>
          <div><div class="tag-line">Time to examination</div>${countdown()}<p class="small muted">${prepWeek()}</p>
            <p class="small">${m ? h`${m.start > now ? 'Next milestone' : 'Milestone'}: <a href="#/countdown">${m.title}</a> · ${m.description}` : 'No current milestone'}</p></div>
          <div class="hero-core"><canvas id="core" role="img" aria-label="${coreLabel}"></canvas></div>
          <div><div class="tag-line">Overall readiness</div><div class="ready"><b>${overall === null ? '—' : overall + '%'}</b></div>${bar(overall, overall === 100)}
            <p class="small muted">${overall === null ? 'Add chapters to light up the core.' : 'Lit nodes are your completed syllabus share. Hover a ring for its subject and click to open it.'}</p>
            ${subs.map((x, i) => { const p = L.syllabus(chaptersOf(x.id)); return h`<a class="ring-row" href="#/${x.id}"><span><i style="background:${ringColors[i]}"></i>${x.name}</span><b>${p === null ? '—' : p + '%'}</b></a>`; })}</div></section>
        <div class="grid stats">${stat('Study this week', hrs(L.minutes(lg, ws, L.addDays(ws, 6))))}${stat('Study this month', hrs(monthMin))}${stat('Daily average', hrs(dailyAvg), 'since preparation began')}
          ${stat('Completed tasks', D().tasks.filter(t => t.status === 'completed').length)}${stat('Pending tasks', D().tasks.filter(L.isOpen).length)}${stat('Weekly productivity', week.productivity === null ? '—' : week.productivity + '%')}
          ${stat('Study streak', L.streak(lg, D().tasks) + ' d')}${stat('Papers attempted', D().papers.length)}</div>
        <div class="grid">${prioritySubjects().map(s => {
          const chs = chaptersOf(s.id), sy = L.syllabus(chs), cur = currentChapter(s), res = latestResult(s.id);
          return h`<a class="card" href="#/${s.id}"><h2>${s.name}</h2><b style="font-size:1.6rem">${sy === null ? '—' : sy + '%'}</b> <span class="muted">syllabus</span>${bar(sy, sy === 100)}
            <div class="small">This week: <b>${hrs(L.minutes(lg, ws, L.addDays(ws, 6), s.id))}</b>${s.weeklyTarget ? ` of ${s.weeklyTarget} h` : ''}<br>Chapters completed: <b>${chs.filter(c => L.finished(c, C())).length} / ${chs.length}</b><br>Current chapter: <b>${cur ? cur.name : '—'}</b><br>Latest result: <b>${res ? res.text : 'none yet'}</b></div></a>`;
        })}</div>
        <div class="grid">
          ${card("Today's timetable", [sessions.length ? sessions.map(sessionRow) : empty(now < C().prepStart ? `Your timetable begins ${L.fmt(C().prepStart)}.` : 'Nothing scheduled today.'), btn('sessionAdd', '+ Session', now)])}
          ${card(`Today's missions · ${p === null ? 'no tasks' : p + '% complete'}`, [bar(p, p >= 85), todays.length ? todays.map(taskRow) : empty('No tasks set for today.'), btn('taskAdd', '+ Task', now, 'primary')])}
          ${card('Upcoming sessions', upcoming.length ? upcoming.map(sessionRow) : empty('No upcoming sessions scheduled. Open the planner to add next week.'))}
          ${card(`Overdue tasks (${overdue.length})`, overdue.length ? [overdue.slice(0, 5).map(taskRow), h`<a href="#/missions">Open Daily Missions</a>`] : empty('Nothing overdue.'))}
          ${card('Mission log', activity().length ? activity().map(x => h`<div class="log"><span class="muted">${short(x.date)}</span><span>${x.icon} ${x.text}</span></div>`) : empty('No activity yet. Complete a task or record a session.'))}
        </div>
        ${C().showQuote && q ? h`<section class="card"><p class="quote">“${q.text}”</p><span class="small muted">${q.category}</span></section>` : ''}
        ${!C().lastBackup || L.diffDays(C().lastBackup.slice(0, 10), now) >= 7 ? h`<p class="small muted">Backup: ${C().lastBackup ? 'last made ' + L.fmt(C().lastBackup.slice(0, 10)) : 'none yet'}. <a href="#/settings">Export one</a> weekly.</p>` : ''}`;
    },
  };

  /* ================= subjects and syllabus ================= */
  const PHYSICS_CHECKS = ['Theory', 'Equations and derivations', 'Worked examples', 'Structured questions', 'Past-paper questions', 'Chapter tests'];
  const SECTION_LISTS = { maths: [['pure', 'Pure Mathematics'], ['applied', 'Applied Mathematics']], ict: [['theory', 'Theory topics'], ['practical', 'Practical topics']] };
  const lines = s => s.split('\n').map(x => x.trim()).filter(Boolean);

  async function saveChapter(c) {
    const ops = [{ store: 'chapters', put: c }, { store: 'progress', put: { id: `${c.id}:${L.today()}`, chapterId: c.id, subject: c.subject, date: L.today(), value: L.completion(c) } }];
    await apply(ops);
  }
  function chapterForm(c, subject, section) {
    const sections = SECTION_LISTS[subject];
    const fields = [
      { name: 'name', label: 'Chapter / topic name', value: c?.name, required: true, wide: true },
      ...(sections ? [{ name: 'section', label: 'Area', type: 'select', value: c?.section || section, options: sections }] : []),
      { name: 'difficulty', label: 'Difficulty', type: 'select', value: c?.difficulty || 3, options: [[1, '1 – easy'], [2, '2'], [3, '3 – medium'], [4, '4'], [5, '5 – very hard']] },
      { name: 'theory', label: 'Theory %', type: 'number', min: 0, max: 100, value: c?.theory || 0 },
      { name: 'practice', label: 'Question practice %', type: 'number', min: 0, max: 100, value: c?.practice || 0 },
      { name: 'revision', label: 'Revision %', type: 'number', min: 0, max: 100, value: c?.revision || 0 },
      { name: 'questions', label: 'Questions attempted', type: 'number', min: 0, max: 100000, step: 1, value: c?.questions || 0 },
      { name: 'manualStatus', label: 'Status', type: 'select', value: c?.manualStatus || '', options: [['', 'Automatic'], ...Object.entries(L.STATUS).filter(([k]) => k !== 'mastered')], hint: 'Mastered is earned from revision and assessments' },
      ...(subject === 'physics' ? PHYSICS_CHECKS.map((p, i) => ({ name: 'check' + i, label: p + ' covered', type: 'checkbox', value: c?.checks?.[i] })) : []),
      { name: 'subtopics', label: 'Subtopics, one per line (start a line with x and a space when done; reorder by moving lines)', type: 'textarea', value: (c?.subtopics || []).map(s => (s.done ? 'x ' : '') + s.name).join('\n') },
      { name: 'weak', label: 'Weak areas', type: 'textarea', value: c?.weak },
      { name: 'notes', label: 'Personal notes', type: 'textarea', value: c?.notes },
      { name: 'current', label: 'This is my current chapter', type: 'checkbox', value: c && C().subjects.find(s => s.id === subject).currentChapter === c.id },
    ];
    form({
      title: c ? 'Edit chapter' : 'Add chapter', fields,
      extra: c ? [{ label: 'Delete', danger: true, run: () => actions.chapterDelete(c.id) }] : [],
      onSubmit: async v => {
        const { current, subtopics, ...rest } = v;
        const checks = subject === 'physics' ? PHYSICS_CHECKS.map((_, i) => rest['check' + i]) : [];
        PHYSICS_CHECKS.forEach((_, i) => delete rest['check' + i]);
        const rec = {
          assessments: [], order: Math.max(0, ...chaptersOf(subject).map(x => x.order)) + 1, ...c, ...rest,
          id: c?.id || uid(), subject, section: rest.section || '', difficulty: +rest.difficulty, checks,
          subtopics: lines(subtopics).map(s => /^x\s+/i.test(s) ? { name: s.replace(/^x\s+/i, ''), done: true } : { name: s, done: false }),
        };
        await saveChapter(rec);
        const subj = C().subjects.find(s => s.id === subject);
        if (current || subj.currentChapter === rec.id) await saveCfg({ subjects: C().subjects.map(s => s.id === subject ? { ...s, currentChapter: current ? rec.id : '' } : s) });
      },
    });
  }
  actions.chapterAdd = id => { const [subject, section] = id.split(':'); chapterForm(null, subject, section); };
  actions.chapterEdit = id => { const c = find('chapters', id); chapterForm(c, c.subject); };
  actions.chapterDelete = async id => {
    const c = find('chapters', id);
    if (!await confirmBox(`Delete "${c.name}"?`, 'Its subtopics, assessments and progress history are removed. This cannot be undone.', 'Delete')) return;
    await apply([{ store: 'chapters', del: id }, ...D().progress.filter(p => p.chapterId === id).map(p => ({ store: 'progress', del: p.id }))]);
    render();
  };
  actions.chapterMove = async key => {
    const [id, dir] = key.split(':'), c = find('chapters', id);
    const list = chaptersOf(c.subject).filter(x => x.section === c.section), i = list.findIndex(x => x.id === id), other = list[i + +dir];
    if (!other) return;
    await apply([{ store: 'chapters', put: { ...c, order: other.order } }, { store: 'chapters', put: { ...other, order: c.order } }]);
    render();
  };
  function assessmentForm(c, i) {
    const a = c.assessments[i];
    form({
      title: `${a ? 'Edit' : 'Add'} assessment – ${c.name}`,
      fields: [
        { name: 'name', label: 'Assessment name', value: a?.name, required: true, wide: true },
        { name: 'date', label: 'Date', type: 'date', value: a?.date || L.today(), required: true },
        { name: 'mark', label: 'Mark (%)', type: 'number', min: 0, max: 100, value: a?.mark, required: true },
      ],
      extra: a ? [{ label: 'Delete', danger: true, run: async () => { if (await confirmBox('Delete assessment?', 'This cannot be undone.', 'Delete')) { await saveChapter({ ...c, assessments: c.assessments.filter((_, j) => j !== i) }); render(); } } }] : [],
      onSubmit: async v => {
        if (v.date > L.today()) return 'The date cannot be in the future.';
        const list = [...c.assessments]; if (a) list[i] = v; else list.push(v);
        await saveChapter({ ...c, assessments: list });
      },
    });
  }
  actions.assessAdd = id => assessmentForm(find('chapters', id));
  actions.assessEdit = key => { const [id, i] = key.split(':'); assessmentForm(find('chapters', id), +i); };

  const chapterCard = c => {
    const st = L.status(c, C()), p = L.completion(c), m = L.recentMark(c);
    return h`<div class="item ${st === 'mastered' ? 'completed' : st === 'not_started' ? '' : 'in_progress'}"><div class="row between"><div class="title">${c.name}</div><div class="row"><span class="tag ${st === 'mastered' ? 'g' : st === 'not_started' ? '' : 'c'}">${L.STATUS[st]}</span><span class="tag">Difficulty ${c.difficulty}/5</span></div></div>
      ${bar(p, st === 'mastered')}<div class="small muted">${p}% complete · theory ${c.theory}% · practice ${c.practice}% · revision ${c.revision}% · ${c.questions} questions${m !== null ? ` · recent average ${Math.round(m)}%` : ''}</div>
      ${c.subject === 'physics' ? h`<div class="row">${PHYSICS_CHECKS.map((n, i) => h`<span class="tag ${c.checks?.[i] ? 'g' : ''}">${c.checks?.[i] ? '✓ ' : ''}${n}</span>`)}</div>` : ''}
      ${c.subtopics.length ? h`<details class="small"><summary>Subtopics ${c.subtopics.filter(s => s.done).length}/${c.subtopics.length}</summary>${c.subtopics.map(s => h`<div>${s.done ? '✓' : '○'} ${s.name}</div>`)}</details>` : ''}
      ${c.assessments.length ? h`<details class="small"><summary>Assessments (${c.assessments.length})</summary>${c.assessments.map((a, i) => h`<div class="row"><span>${L.fmt(a.date)} · ${a.name}: <b>${a.mark}%</b></span>${btn('assessEdit', 'Edit', `${c.id}:${i}`, 'sm')}</div>`)}</details>` : ''}
      ${c.weak ? h`<div class="small"><b>Weak areas:</b> ${c.weak}</div>` : ''}${c.notes ? h`<div class="small"><b>Notes:</b> ${c.notes}</div>` : ''}
      <div class="row">${btn('chapterEdit', 'Edit / update', c.id, 'sm')}${btn('assessAdd', '+ Assessment', c.id, 'sm')}${btn('chapterMove', '↑', c.id + ':-1', 'sm')}${btn('chapterMove', '↓', c.id + ':1', 'sm')}${btn('chapterDelete', 'Delete', c.id, 'sm danger')}</div></div>`;
  };
  const subjectView = id => ({
    html: () => {
      const s = C().subjects.find(x => x.id === id), chs = chaptersOf(id), sy = L.syllabus(chs), ws = L.weekStart(L.today());
      const groups = SECTION_LISTS[id] || [['', 'Chapters (order them from fundamentals to advanced)']];
      return h`${head(s.name, btn('chapterAdd', '+ Chapter', id + (SECTION_LISTS[id] ? ':' + SECTION_LISTS[id][0][0] : ''), 'primary'))}<p class="muted">${s.focus}</p>
        <div class="grid stats">${stat('Syllabus', sy === null ? '—' : sy + '%')}${stat('Completed chapters', `${chs.filter(c => L.finished(c, C())).length} / ${chs.length}`)}${stat('Mastered', chs.filter(c => L.mastered(c, C())).length)}${stat('Study this week', hrs(L.minutes(log(), ws, L.addDays(ws, 6), id)))}${stat('Questions attempted', L.sum(chs, c => c.questions))}${stat('Latest result', latestResult(id)?.text.split(' · ')[0] || '—')}</div>
        <p class="small muted">Chapter completion = theory 40% + practice 35% + revision 25%. Mastered needs theory 100%, revision at least ${C().masteryRevision}% and an average of at least ${C().masteryMark}% over the last three assessments.</p>
        ${groups.map(([key, label]) => {
          const list = key ? chs.filter(c => c.section === key) : chs;
          return h`<section class="card"><div class="row between"><h2>${label}${key ? ` · ${L.syllabus(list) === null ? 'no topics' : L.syllabus(list) + '%'}` : ''}</h2>${btn('chapterAdd', '+ Add', key ? `${id}:${key}` : id, 'sm')}</div>${list.length ? list.map(chapterCard) : empty('Nothing here yet. Add your syllabus chapter by chapter.')}</section>`;
        })}`;
    },
  });
  ['physics', 'maths', 'ict'].forEach(id => { views[id] = subjectView(id); });

  /* ================= paper day ================= */
  const PTYPES = ['Full paper', 'Structured essay', 'Multiple choice', 'Topic-based assessment', 'Timed practice'];
  function paperForm(p) {
    form({
      title: p ? 'Edit paper record' : 'Record a paper',
      fields: [
        { name: 'subject', label: 'Subject', type: 'select', value: p?.subject || 'physics', options: C().subjects.map(s => [s.id, s.name]) },
        { name: 'type', label: 'Paper type', type: 'select', value: p?.type || PTYPES[0], options: PTYPES.map(t => [t, t]) },
        { name: 'name', label: 'Paper name', value: p?.name, required: true, wide: true },
        { name: 'year', label: 'Examination year', type: 'number', min: 0, max: 2100, step: 1, value: p?.year || '' },
        { name: 'date', label: 'Date attempted', type: 'date', value: p?.date || L.today(), required: true },
        { name: 'allotted', label: 'Time allocated (min)', type: 'number', min: 0, max: 1440, value: p?.allotted ?? '' },
        { name: 'taken', label: 'Time taken (min)', type: 'number', min: 0, max: 1440, value: p?.taken ?? '' },
        { name: 'marks', label: 'Marks obtained', type: 'number', min: 0, value: p?.marks ?? '', required: true },
        { name: 'total', label: 'Total marks', type: 'number', min: 0.01, max: 100000, value: p?.total || 100, required: true },
        { name: 'topics', label: 'Topics examined', type: 'textarea', value: p?.topics },
        { name: 'mistakes', label: 'Mistakes', type: 'textarea', value: p?.mistakes },
        { name: 'weak', label: 'Weak areas', type: 'textarea', value: p?.weak },
        { name: 'observations', label: 'Personal observations', type: 'textarea', value: p?.observations },
      ],
      extra: p ? [{ label: 'Delete', danger: true, run: () => del('papers', p.id, 'paper record') }] : [],
      onSubmit: async v => {
        if (v.marks > v.total) return 'Marks obtained cannot exceed total marks.';
        if (v.date > L.today()) return 'The date cannot be in the future.';
        await save('papers', { created: Date.now(), ...p, ...v, id: p?.id || uid() });
      },
    });
  }
  actions.paperAdd = () => paperForm();
  actions.paperEdit = id => paperForm(find('papers', id));
  const signed = n => n === null ? '—' : (n > 0 ? '+' : '') + n;
  const scoreSeries = list => {
    const dates = [...new Set(list.map(p => p.date))].sort();
    return { labels: dates.map(short), series: C().subjects.map((s, i) => ({ name: s.name, color: Charts.COLORS[i], values: dates.map(d => L.avg(list.filter(p => p.date === d && p.subject === s.id).map(L.paperPct))) })) };
  };
  const paperList = () => D().papers.filter(p => (!ui.xsubject || p.subject === ui.xsubject) && (!ui.xtype || p.type === ui.xtype)).sort(L.byDate);
  views.papers = {
    html: () => {
      const list = paperList(), scores = list.map(L.paperPct);
      return h`${head('Paper Day', btn('paperAdd', '+ Record paper', '', 'primary'))}
        <div class="filters">${filter('xsubject', 'Subject', [['', 'All'], ...C().subjects.map(s => [s.id, s.name])])}${filter('xtype', 'Paper type', [['', 'All'], ...PTYPES.map(t => [t, t])])}</div>
        <div class="grid stats">${stat('Attempts', list.length)}${stat('Latest score', list.length ? scores[scores.length - 1] + '%' : '—')}${stat('Highest score', list.length ? Math.max(...scores) + '%' : '—')}${stat('Average score', list.length ? R(L.avg(scores)) + '%' : '—')}</div>
        ${card('Subject-wise performance', table(['Subject', 'Attempts', 'Latest', 'Highest', 'Average', 'Improvement'], C().subjects.map(s => {
          const x = list.filter(p => p.subject === s.id), v = x.map(L.paperPct);
          return h`<tr><td>${s.name}</td><td>${x.length}</td><td>${x.length ? v[v.length - 1] + '%' : '—'}</td><td>${x.length ? Math.max(...v) + '%' : '—'}</td><td>${x.length ? R(L.avg(v)) + '%' : '—'}</td><td>${signed(L.improvement(x))}</td></tr>`;
        })))}
        <div class="grid">${chartBox('c-marks', 'Marks over time', 'Percentage by date and subject. Improvement above compares your newer half of attempts with the older half.')}${chartBox('c-time', 'Time management', 'Time taken as a percentage of time allocated. Above 100 means you overran.')}</div>
        ${card('Paper history', list.length ? table(['Date', 'Paper', 'Score', 'Change', 'Time', 'Details', ''], [...list].reverse().map(p => h`<tr><td>${L.fmt(p.date)}</td><td><b>${p.name}</b><br><span class="small muted">${subjectName(p.subject)} · ${p.type}${p.year ? ' · ' + p.year : ''}</span></td><td>${p.marks}/${p.total}<br><b>${L.paperPct(p)}%</b></td><td title="Versus previous attempt of the same subject and type">${signed(L.paperChange(p, D().papers))}</td><td>${p.taken || '—'}/${p.allotted || '—'}</td>
          <td class="small">${[['Topics', p.topics], ['Mistakes', p.mistakes], ['Weak', p.weak], ['Notes', p.observations]].filter(x => x[1]).map(x => h`<div><b>${x[0]}:</b> ${x[1]}</div>`)}</td><td>${btn('paperEdit', 'Edit', p.id, 'sm')}</td></tr>`)) : empty('No papers recorded yet. Your first Sunday result will appear here.'))}`;
    },
    after: () => {
      const list = paperList(), timed = list.filter(p => p.taken && p.allotted);
      Charts.line($('#c-marks'), { ...scoreSeries(list), max: 100, unit: '%', emptyText: 'Record a paper to see your marks.' });
      Charts.line($('#c-time'), { labels: timed.map(p => short(p.date)), series: [{ name: 'Time used', values: timed.map(p => R(p.taken / p.allotted * 100)) }], unit: '%', emptyText: 'Enter time allocated and taken to see this trend.' });
    },
  };

  /* ================= analytics ================= */
  const filters = () => {
    const now = L.today(), preset = ui.apreset || '8w';
    let from = L.addDays(L.weekStart(now), -49), to = now;
    if (preset === 'week') from = L.weekStart(now);
    if (preset === 'month') from = now.slice(0, 8) + '01';
    if (preset === 'all') from = [C().prepStart, ...log().map(e => e.date), ...D().tasks.map(t => t.date), ...D().papers.map(p => p.date)].sort()[0];
    if (preset === 'custom') { from = ui.afrom || from; to = ui.ato || to; }
    if (from > to) from = to;
    if (L.diffDays(from, to) > 730) from = L.addDays(to, -730);
    return { preset, from, to, subject: ui.asubject || '', activity: ui.aactivity || '' };
  };
  function analysis() {
    const f = filters(), inRange = x => x.date >= f.from && x.date <= f.to, bySub = x => !f.subject || x.subject === f.subject;
    const lg = log().filter(e => inRange(e) && bySub(e) && (!f.activity || e.activity === f.activity));
    const tasks = D().tasks.filter(t => inRange(t) && bySub(t));
    const papers = D().papers.filter(p => inRange(p) && bySub(p)).sort(L.byDate);
    const sessions = D().sessions.filter(s => inRange(s) && bySub(s) && (!f.activity || s.type === f.activity) && (C().countClasses || s.type !== 'class'));
    const days = L.range(f.from, f.to);
    const weeks = [...new Set(days.map(L.weekStart))];
    return { f, lg, tasks, papers, sessions, days, weeks };
  }
  function insights({ f, lg, papers }) {
    const out = [];
    const since = lg.map(e => e.date).sort()[0];
    if (since && L.diffDays(since, f.to) >= 6) {
      // Average per weekday, counted from the first recorded day in the range.
      const by = DAYS.map((name, i) => { const ds = L.range(since, f.to).filter(d => L.dow(d) === i); return { name, v: L.avg(ds.map(d => L.minutes(lg, d, d))) }; }).filter(x => x.v !== null).sort((a, b) => b.v - a.v);
      out.push(['Most productive day', `${by[0].name} (average ${hrs(by[0].v)})`], ['Least productive day', `${by[by.length - 1].name} (average ${hrs(by[by.length - 1].v)})`]);
    } else out.push(['Most and least productive day', 'Needs at least 7 days since the first recorded study in this range.']);
    const subs = C().subjects.filter(s => !f.subject || s.id === f.subject);
    if (lg.length && subs.length > 1) {
      const rows = subs.map(s => ({ s, min: L.sum(lg.filter(e => e.subject === s.id), e => e.min) }));
      const targeted = rows.every(r => r.s.weeklyTarget);
      rows.sort((a, b) => targeted ? a.min / a.s.weeklyTarget - b.min / b.s.weeklyTarget : a.min - b.min);
      out.push(['Most neglected subject', `${rows[0].s.name}: ${hrs(rows[0].min)} in this range${targeted ? ', lowest relative to its target' : ''}.`]);
    } else out.push(['Most neglected subject', 'Needs recorded study time with all subjects shown.']);
    const imp = subs.map(s => ({ s, v: L.improvement(papers.filter(p => p.subject === s.id)) })).filter(x => x.v !== null).sort((a, b) => b.v - a.v);
    out.push(['Greatest improvement', !imp.length ? 'Needs two or more papers in one subject.' : imp[0].v > 0 ? `${imp[0].s.name}: +${imp[0].v} points (newer papers against older).` : 'No subject shows a rise in paper scores in this range.']);
    // Targets are judged on the last completed week so an unfinished week is not penalised.
    const last = L.addDays(L.weekStart(L.today()), -7), all = log();
    const targeted = subs.filter(s => s.weeklyTarget);
    const behind = targeted.filter(s => L.minutes(all, last, L.addDays(last, 6), s.id) / 60 < s.weeklyTarget);
    out.push(['Behind target (last full week)', !targeted.length ? 'Set weekly targets in Settings to enable this.' : last < L.weekStart(C().prepStart) ? 'Available after your first full preparation week.' : behind.length ? behind.map(s => `${s.name} (${hrs(L.minutes(all, last, L.addDays(last, 6), s.id))} of ${s.weeklyTarget} h)`).join(', ') : 'All targeted subjects met their targets.']);
    const need = L.revisionNeeds(D().chapters.filter(c => !f.subject || c.subject === f.subject), C());
    out.push(['Chapters needing revision', need.length ? need.map(x => `${x.c.name}: ${x.why.join('; ')}`).join(' | ') : D().chapters.length ? 'None flagged.' : 'Add chapters and assessments to enable this.']);
    return out;
  }
  views.analytics = {
    html: () => {
      const a = analysis();
      return h`${head('Performance Intelligence')}
        <div class="filters">${filter('apreset', 'Period', [['week', 'This week'], ['month', 'This month'], ['8w', 'Last 8 weeks'], ['all', 'All time'], ['custom', 'Custom dates']], '8w')}
          ${a.f.preset === 'custom' ? [dateFilter('afrom', 'From', a.f.from), dateFilter('ato', 'To', a.f.to)] : ''}
          ${filter('asubject', 'Subject', [['', 'All'], ...subjectOptions()])}${filter('aactivity', 'Activity type', [['', 'All'], ...Object.entries(TYPES)])}</div>
        <p class="small muted">${L.fmt(a.f.from)} to ${L.fmt(a.f.to)}. Activity type applies to study-time and session charts. Syllabus charts always show current progress.</p>
        ${card('Findings', table(['Question', 'Answer from your data'], insights(a).map(([k, v]) => h`<tr><td><b>${k}</b></td><td>${v}</td></tr>`)))}
        <div class="grid">
          ${chartBox('a-weekly', 'Weekly study hours by subject', 'Recorded time only, stacked by subject. Weeks start on Monday.')}
          ${chartBox('a-pva', 'Planned versus actual hours', 'Planned = timed planner sessions up to today. Actual = recorded study, including task time.')}
          ${chartBox('a-daily', 'Daily study hours', 'Recorded hours per day (last 31 days of the range).')}
          ${chartBox('a-taskday', 'Daily task completion', 'Tasks completed against tasks not completed on each day (last 14 days of the range).')}
          ${chartBox('a-prod', 'Weekly productivity', 'Weighted mission score for each week with tasks.')}
          ${chartBox('a-exam', 'Weekly examination scores', 'Average paper percentage in each week.')}
          ${chartBox('a-marks', 'Paper marks over time', 'Every paper date, as a percentage.')}
          ${chartBox('a-trend', 'Subject-wise performance trends', 'Weekly average of papers and chapter assessments for each subject.')}
          ${chartBox('a-syl', 'Subject-wise syllabus progress', 'Average chapter completion.')}
          ${chartBox('a-status', 'Syllabus status distribution', 'Number of chapters at each stage.')}
          ${chartBox('a-dist', 'Study hours by subject', 'Share of recorded time.')}
          ${chartBox('a-act', 'Study time by activity', 'Task work is time recorded on tasks.')}
          ${chartBox('a-tasks', 'Completed versus pending tasks', 'Carried-forward originals are shown separately.')}
        </div>`;
    },
    after: () => {
      const { f, lg, tasks, papers, sessions, days, weeks } = analysis();
      const wl = weeks.map(short), we = w => L.addDays(w, 6), now = L.today();
      const subs = subjectOptions().filter(([id]) => !f.subject || id === f.subject);
      const colour = id => Charts.COLORS[subjectOptions().findIndex(x => x[0] === id)];
      const mins = (w, pred = () => true) => L.sum(lg.filter(e => e.date >= w && e.date <= we(w) && pred(e)), e => e.min) / 60;
      const none = 'No recorded study in this selection. Mark sessions completed or add task time.';
      Charts.bar($('#a-weekly'), { labels: wl, stacked: true, unit: ' h', emptyText: none, series: subs.map(([id, name]) => ({ name, color: colour(id), values: weeks.map(w => mins(w, e => e.subject === id)) })) });
      Charts.bar($('#a-pva'), { labels: wl, unit: ' h', emptyText: 'No timed sessions or study in this selection.', series: [{ name: 'Planned', color: '#4f8ff7', values: weeks.map(w => L.sum(sessions.filter(s => s.date >= w && s.date <= we(w) && s.date <= now), L.plannedMin) / 60) }, { name: 'Actual', color: '#34d399', values: weeks.map(w => mins(w)) }] });
      const d31 = days.slice(-31);
      Charts.line($('#a-daily'), { labels: lg.length ? d31.map(short) : [], unit: ' h', emptyText: none, series: [{ name: 'Study', values: d31.map(d => L.minutes(lg, d, d) / 60) }] });
      const d14 = days.slice(-14), on = (d, done) => tasks.filter(t => t.date === d && (t.status === 'completed') === done).length;
      Charts.bar($('#a-taskday'), { labels: d14.map(short), stacked: true, emptyText: 'No tasks in this period.', series: [{ name: 'Completed', color: '#34d399', values: d14.map(d => on(d, true)) }, { name: 'Not completed', color: '#fbbf24', values: d14.map(d => on(d, false)) }] });
      Charts.line($('#a-prod'), { labels: tasks.some(t => t.date <= now) ? wl : [], max: 100, unit: '%', emptyText: 'Add tasks to measure productivity.', series: [{ name: 'Productivity', values: weeks.map(w => L.score(tasks.filter(t => t.date >= w && t.date <= we(w) && t.date <= now), C().weights)) }] });
      Charts.bar($('#a-exam'), { labels: wl, max: 100, unit: '%', allowZero: true, emptyText: 'No papers in this period.', series: [{ name: 'Average score', values: weeks.map(w => L.avg(papers.filter(p => p.date >= w && p.date <= we(w)).map(L.paperPct))) }] });
      Charts.line($('#a-marks'), { ...scoreSeries(papers), max: 100, unit: '%', emptyText: 'No papers in this period.' });
      const results = [...papers.map(p => ({ date: p.date, subject: p.subject, v: L.paperPct(p) })), ...D().chapters.flatMap(c => c.assessments.filter(a => a.date >= f.from && a.date <= f.to && (!f.subject || c.subject === f.subject)).map(a => ({ date: a.date, subject: c.subject, v: a.mark })))];
      Charts.line($('#a-trend'), { labels: results.length ? wl : [], max: 100, unit: '%', emptyText: 'No papers or assessments in this period.', series: C().subjects.map((s, i) => ({ name: s.name, color: Charts.COLORS[i], values: weeks.map(w => L.avg(results.filter(r => r.subject === s.id && r.date >= w && r.date <= we(w)).map(r => r.v))) })) });
      const chs = D().chapters.filter(c => !f.subject || c.subject === f.subject);
      const shown = C().subjects.filter(s => !f.subject || s.id === f.subject);
      Charts.bar($('#a-syl'), { labels: chs.length ? shown.map(s => s.id === 'maths' ? 'Maths' : s.name) : [], max: 100, unit: '%', allowZero: true, emptyText: 'Add chapters to see syllabus progress.', series: [{ name: 'Completion', values: shown.map(s => L.syllabus(chs.filter(c => c.subject === s.id)) || 0) }] });
      Charts.doughnut($('#a-status'), { emptyText: 'No chapters yet.', items: Object.entries(L.STATUS).map(([k, name], i) => ({ name, color: ['#94a3b8', '#4f8ff7', '#fbbf24', '#a78bfa', '#34d399'][i], value: chs.filter(c => L.status(c, C()) === k).length })) });
      Charts.doughnut($('#a-dist'), { unit: ' h', emptyText: none, items: subs.map(([id, name]) => ({ name, color: colour(id), value: L.sum(lg.filter(e => e.subject === id), e => e.min) / 60 })) });
      Charts.doughnut($('#a-act'), { unit: ' h', emptyText: none, items: Object.entries(TYPES).map(([k, name]) => ({ name, value: L.sum(lg.filter(e => e.activity === k), e => e.min) / 60 })) });
      Charts.doughnut($('#a-tasks'), { emptyText: 'No tasks in this period.', items: [{ name: 'Completed', color: '#34d399', value: tasks.filter(t => t.status === 'completed').length }, { name: 'Pending / unfinished', color: '#fbbf24', value: tasks.filter(L.isOpen).length }, { name: 'Carried forward', color: '#94a3b8', value: tasks.filter(t => t.carriedTo).length }] });
    },
  };

  /* ================= weekly reviews ================= */
  const QUESTIONS = [['accomplished', 'What did I accomplish?'], ['struggled', 'What did I struggle with?'], ['improve', 'What should I improve?'], ['priorities', "What are next week's priorities?"]];
  const reviewWeek = () => ui.rweek || L.weekStart(L.today());
  actions.rshift = n => { ui.rweek = L.addDays(reviewWeek(), 7 * +n); render(); };
  actions.ropen = w => { ui.rweek = w; render(); window.scrollTo(0, 0); };
  views.reviews = {
    html: () => {
      const ws = reviewWeek(), s = L.weekSummary(D(), C(), ws), r = find('reviews', ws) || {}, current = L.weekStart(L.today());
      const past = [...new Set([...D().weeks.map(w => w.id), ...D().reviews.map(x => x.id), ...D().tasks.map(t => L.weekStart(t.date)), ...D().papers.map(p => L.weekStart(p.date))])].filter(w => w <= current).sort().reverse();
      return h`${head('Weekly Reviews', [btn('rshift', '‹ Previous', -1), btn('rshift', 'Next ›', 1)])}
        <p><b>${short(ws)} – ${L.fmt(s.we)}</b> <span class="tag ${s.we < L.today() ? 'g' : 'a'}">${s.we < L.today() ? 'Week complete' : ws > L.today() ? 'Upcoming' : 'In progress – final on Sunday night'}</span></p>
        <div class="grid stats">${stat('Planned hours', R(s.planned), 'timed sessions')}${stat('Actual hours', R(s.actual))}${stat('Tasks completed', `${s.completed} / ${s.total}`)}${stat('Tasks missed', s.missed)}${stat('Productivity', s.productivity === null ? '—' : s.productivity + '%')}${stat('Most productive day', s.best ? wd(s.best.date) : '—', s.best ? hrs(s.best.min) : '')}${stat('Weakest subject', s.weakest ? s.weakest.name : '—', s.weakest ? (s.weakest.target ? 'furthest below target' : 'least study time') : '')}</div>
        <div class="grid">${card('Subject-wise progress', table(['Subject', 'Hours', 'Target', 'Syllabus change'], s.subjects.map(x => h`<tr><td>${x.name}</td><td>${R(x.hours)}</td><td>${x.target || '—'}</td><td>${x.gain === null ? '—' : signed(x.gain) + ' pts'}</td></tr>`)))}
          ${card('Paper scores', s.papers.length ? s.papers.map(p => h`<p>${subjectName(p.subject)} · ${p.name}: <b>${L.paperPct(p)}%</b></p>`) : empty('No papers this week.'))}
          ${card('Major achievements', s.achievements.length ? h`<ul>${s.achievements.map(a => h`<li>${a}</li>`)}</ul>` : empty('Nothing recorded yet.'))}
          ${card('Outstanding objectives', s.outstanding.length ? h`<ul>${s.outstanding.slice(0, 15).map(a => h`<li>${a}</li>`)}</ul>${s.outstanding.length > 15 ? h`<p class="muted">and ${s.outstanding.length - 15} more</p>` : ''}` : empty('Nothing outstanding.'))}</div>
        <section class="card"><h2>Reflection <span class="small muted" id="saved">saves automatically</span></h2>${QUESTIONS.map(([k, q]) => h`<label class="f">${q}<textarea rows="3" data-review="${k}">${r[k] || ''}</textarea></label>`)}</section>
        ${card('Previous weeks', past.length ? h`<div class="row">${past.map(w => btn('ropen', short(w), w, w === ws ? 'primary sm' : 'sm'))}</div>` : empty('Past weeks appear here once preparation begins.'))}`;
    },
    after: main => {
      const ws = reviewWeek();
      main.querySelectorAll('[data-review]').forEach(t => {
        t.oninput = async () => { await save('reviews', { ...(find('reviews', ws) || {}), id: ws, [t.dataset.review]: t.value }); $('#saved').textContent = 'saved'; };
      });
    },
  };

  /* ================= quotes ================= */
  const BUILT_IN = {
    Discipline: ['Start before you feel ready.', 'Keep the appointment you made with yourself.', 'Do the planned work first.', 'A clear desk, a clear task, a set time.', 'Discipline is today’s page, finished.', 'Decide once, then begin each day.', 'Protect the first hour.'],
    Consistency: ['A little every day outlasts a rush at the end.', 'Show up again tomorrow.', 'One problem today keeps the chain unbroken.', 'Steady beats spectacular.', 'Small sessions add up to mastery.', 'Return to it before you forget it.', 'Your habits sit the exam with you.'],
    Mathematics: ['Write the next line; the path often appears.', 'Check the step you were most sure of.', 'A wrong attempt shows where to look.', 'Draw it before you solve it.', 'Speed grows from accuracy.', 'Understand the method, then practise it until it flows.', 'Every proof is built one reason at a time.'],
    Physics: ['Begin with the diagram.', 'Know what is conserved.', 'Check the units before the answer.', 'Derive it once and you will remember it longer.', 'Name every force before writing an equation.', 'Ask what happens at the extremes.', 'Concept first, then calculation.'],
    Science: ['A good question is half the work.', 'Test what you think you know.', 'Evidence over guesswork.', 'Curiosity makes revision lighter.', 'Measure, then improve.', 'Being corrected is part of learning.', 'Explain it simply to find the gap.'],
    Perseverance: ['Stuck is a stage, not a verdict.', 'Try one more approach.', 'A hard chapter yields to repeated visits.', 'A low mark is a map of what comes next.', 'Rest if you must, then resume.', 'Progress can be quiet.', 'Finish the question you wanted to skip.'],
    'Personal development': ['Compare yourself with last month’s you.', 'Sleep is part of the study plan.', 'Honest records make better decisions.', 'Ask for help early.', 'Notice what works and keep it.', 'Attention is worth guarding.', 'You are allowed to improve slowly.'],
  };
  const CATS = Object.keys(BUILT_IN);
  // Interleave categories so consecutive days vary.
  App.allQuotes = () => [
    ...BUILT_IN[CATS[0]].flatMap((_, i) => CATS.map((c, j) => ({ id: `b${j}-${i}`, text: BUILT_IN[c][i], category: c }))),
    ...D().quotes.map(q => ({ ...q, custom: true })),
  ];
  actions.favourite = async id => { const f = C().favourites; await saveCfg({ favourites: f.includes(id) ? f.filter(x => x !== id) : [...f, id] }); render(); };
  function quoteForm(q) {
    form({
      title: q ? 'Edit quote' : 'Add your own quote',
      fields: [{ name: 'text', label: 'Quote', type: 'textarea', value: q?.text, required: true }, { name: 'category', label: 'Category', type: 'select', value: q?.category || CATS[0], options: CATS.map(c => [c, c]) }],
      onSubmit: async v => { if (v.text.length > 240) return 'Keep it under 240 characters.'; await save('quotes', { id: q?.id || uid(), text: v.text, category: v.category }); },
    });
  }
  actions.quoteAdd = () => quoteForm();
  actions.quoteEdit = id => quoteForm(find('quotes', id));
  actions.quoteDelete = id => del('quotes', id, 'quote');
  actions.quotePrefs = () => form({
    title: 'Quote preferences',
    fields: [{ name: 'show', label: 'Show a daily quote on the dashboard', type: 'checkbox', value: C().showQuote }, ...CATS.map((c, i) => ({ name: 'c' + i, label: c, type: 'checkbox', value: C().quoteCategories.includes(c) }))],
    onSubmit: async v => { const sel = CATS.filter((_, i) => v['c' + i]); if (v.show && !sel.length) return 'Choose at least one category.'; await saveCfg({ showQuote: v.show, quoteCategories: sel }); },
  });
  views.quotes = {
    html: () => {
      const q = dailyQuote(), cat = ui.qcat || '';
      const list = App.allQuotes().filter(x => !cat || (cat === 'fav' ? C().favourites.includes(x.id) : cat === 'custom' ? x.custom : x.category === cat));
      return h`${head('Motivational Quotes', [btn('quoteAdd', '+ Custom quote', '', 'primary'), btn('quotePrefs', 'Preferences')])}
        ${q ? h`<section class="card"><h2>Today</h2><p class="quote">“${q.text}”</p></section>` : ''}
        <div class="filters">${filter('qcat', 'Show', [['', 'All'], ['fav', 'Favourites'], ['custom', 'My quotes'], ...CATS.map(c => [c, c])])}</div>
        ${list.length ? list.map(x => h`<div class="item"><div class="row between"><div>${x.text}<br><span class="small muted">${x.category}${x.custom ? ' · yours' : ''}</span></div><div class="row">${btn('favourite', C().favourites.includes(x.id) ? '★' : '☆', x.id, 'sm')}${x.custom ? [btn('quoteEdit', 'Edit', x.id, 'sm'), btn('quoteDelete', 'Delete', x.id, 'sm danger')] : ''}</div></div></div>`) : empty('No quotes here yet.')}`;
    },
  };

  /* ================= settings and backup ================= */
  actions.general = () => form({
    title: 'Examination, targets and appearance',
    fields: [
      { name: 'theme', label: 'Theme', type: 'select', value: C().theme, options: [['navy', 'Dark navy'], ['charcoal', 'Charcoal'], ['light', 'Light']] },
      { name: 'prepStart', label: 'Preparation starts', type: 'date', value: C().prepStart, required: true },
      { name: 'examDate', label: 'Examination date', type: 'date', value: C().examDate, required: true },
      { name: 'examTime', label: 'Countdown to time', type: 'time', value: C().examTime, required: true },
      { name: 'dailyTarget', label: 'Daily study target (hours)', type: 'number', min: 0, max: 24, value: C().dailyTarget },
      { name: 'countClasses', label: 'Count class hours as study hours', type: 'checkbox', value: C().countClasses },
      { name: 'high', label: 'Weight: high priority', type: 'number', min: 1, max: 10, value: C().weights.high },
      { name: 'medium', label: 'Weight: medium priority', type: 'number', min: 1, max: 10, value: C().weights.medium },
      { name: 'low', label: 'Weight: low priority', type: 'number', min: 1, max: 10, value: C().weights.low },
      { name: 'masteryRevision', label: 'Mastery: minimum revision %', type: 'number', min: 1, max: 100, value: C().masteryRevision },
      { name: 'masteryMark', label: 'Mastery: minimum assessment %', type: 'number', min: 1, max: 100, value: C().masteryMark },
    ],
    onSubmit: async v => {
      if (v.examDate <= v.prepStart) return 'The examination date must be after the preparation start.';
      if (L.diffDays(v.prepStart, v.examDate) > 750) return 'Keep the preparation period within two years.';
      const { high, medium, low, ...rest } = v;
      await saveCfg({ ...rest, weights: { high, medium, low } });
      App.applyTheme();
      await App.ensurePastWeeks();
    },
  });
  actions.subjectEdit = id => {
    const s = C().subjects.find(x => x.id === id);
    form({
      title: 'Subject settings',
      fields: [
        { name: 'name', label: 'Name', value: s.name, required: true },
        { name: 'priority', label: 'Priority (1 = highest)', type: 'number', min: 1, max: 9, step: 1, value: s.priority },
        { name: 'weeklyTarget', label: 'Weekly target (hours, 0 = none)', type: 'number', min: 0, max: 100, value: s.weeklyTarget },
        { name: 'focus', label: 'Focus', type: 'textarea', value: s.focus },
      ],
      onSubmit: async v => { await saveCfg({ subjects: C().subjects.map(x => x.id === id ? { ...x, ...v } : x) }); },
    });
  };
  function slotForm(t) {
    form({
      title: t ? 'Edit timetable entry' : 'Add timetable entry',
      fields: [
        { name: 'title', label: 'Title', value: t?.title, required: true, wide: true },
        { name: 'day', label: 'Day', type: 'select', value: t?.day || 0, options: DAYS.map((d, i) => [i, d]) },
        { name: 'type', label: 'Activity type', type: 'select', value: t?.type || 'study', options: Object.entries(TYPES).filter(([k]) => k !== 'task') },
        { name: 'subject', label: 'Subject', type: 'select', value: t?.subject || 'general', options: subjectOptions() },
        { name: 'start', label: 'Start', type: 'time', value: t?.start },
        { name: 'end', label: 'End', type: 'time', value: t?.end },
      ],
      extra: t ? [{ label: 'Delete', danger: true, run: async () => { if (await confirmBox('Remove timetable entry?', 'Weeks already created keep their sessions.', 'Remove')) { await saveCfg({ timetable: C().timetable.filter(x => x.id !== t.id) }); render(); } } }] : [],
      onSubmit: async v => {
        if (!!v.start !== !!v.end || (v.start && v.end <= v.start)) return 'Give a start and a later end time, or neither.';
        const rec = { ...v, day: +v.day, id: t?.id || uid() };
        await saveCfg({ timetable: t ? C().timetable.map(x => x.id === t.id ? rec : x) : [...C().timetable, rec] });
        toast('Saved. Applies to weeks not yet created; use "Reset week" to apply it to an existing week.');
      },
    });
  }
  actions.slotAdd = () => slotForm();
  actions.slotEdit = id => slotForm(C().timetable.find(t => t.id === id));
  actions.notifyEdit = () => {
    const n = C().notify;
    form({
      title: 'Reminders',
      fields: [
        { name: 'enabled', label: 'Enable reminders', type: 'checkbox', value: n.enabled },
        { name: 'sessions', label: 'Upcoming study sessions', type: 'checkbox', value: n.sessions },
        { name: 'tasks', label: 'Pending tasks', type: 'checkbox', value: n.tasks },
        { name: 'paperDay', label: 'Paper Day (Saturday evening)', type: 'checkbox', value: n.paperDay },
        { name: 'review', label: 'Weekly review (Sunday)', type: 'checkbox', value: n.review },
        { name: 'milestones', label: 'Milestones due within 7 days', type: 'checkbox', value: n.milestones },
        { name: 'leadMin', label: 'Minutes before a session', type: 'number', min: 1, max: 180, value: n.leadMin },
        { name: 'time', label: 'Daily reminder time', type: 'time', value: n.time, required: true },
      ],
      onSubmit: async v => { await saveCfg({ notify: v }); App.checkReminders(); },
    });
  };
  actions.permission = async () => {
    if (!('Notification' in window)) return toast('This browser has no system notifications. In-app messages still work.');
    toast('Notification permission: ' + await Notification.requestPermission()); render();
  };

  const backupObject = () => ({ app: DB.NAME, version: DB.VERSION, exportedAt: new Date().toISOString(), data: D() });
  function download(prefix) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(backupObject())], { type: 'application/json' }));
    const t = new Date();
    a.download = `${prefix}-${L.today()}-${String(t.getHours()).padStart(2, '0')}${String(t.getMinutes()).padStart(2, '0')}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  actions.export = async () => { await saveCfg({ lastBackup: new Date().toISOString() }); download('al-command-backup'); render(); };

  async function writeAll(data, mode) {
    await DB.tx(DB.STORES, store => DB.STORES.forEach(name => {
      if (mode === 'replace') { store(name).clear(); data[name].forEach(r => store(name).put(r)); return; }
      // Merge: add only records whose id does not exist here. Existing records are never overwritten.
      const have = new Set(D()[name].map(r => r.id));
      const skipWeek = name === 'sessions' ? new Set(D().weeks.map(w => w.id)) : null;
      data[name].filter(r => !have.has(r.id) && !(skipWeek && skipWeek.has(L.weekStart(r.date)))).forEach(r => store(name).put(r));
    }));
    await App.load();
  }
  async function importFile(file) {
    let parsed;
    try { parsed = JSON.parse(await file.text()); } catch { return toast('Import failed: the file is not valid JSON. Nothing was changed.'); }
    const v = DB.validateBackup(parsed);
    if (!v.ok) return confirmBox('Import rejected – nothing was changed', v.errors.join(' '), 'Close');
    const m = $('#modal');
    m.innerHTML = h`<h2>Backup is valid</h2><p>Made ${parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('en-GB') : 'at an unknown time'}.</p><p>${['tasks', 'sessions', 'chapters', 'papers', 'reviews'].map(k => `${v.counts[k]} ${k}`).join(', ')}.</p>
      <p><b>Merge</b> adds records you do not have and never overwrites yours. Sessions are not merged into weeks you already have, and your settings are kept.</p><p><b>Replace</b> restores the backup exactly. A safety copy of current data is downloaded first.</p>
      <div class="row between"><button data-m="cancel">Cancel</button><div class="row"><button data-m="merge">Merge</button><button class="danger" data-m="replace">Replace all</button></div></div>`.s;
    m.querySelectorAll('[data-m]').forEach(b => {
      b.onclick = async () => {
        const mode = b.dataset.m;
        m.close();
        if (mode === 'cancel') return;
        if (mode === 'replace') {
          if (!await confirmBox('Replace all data?', 'Everything currently stored will be replaced by the backup.', 'Replace', 'REPLACE')) return;
          download('safety-copy-before-restore');
        }
        try { await writeAll(v.data, mode); toast('Import complete.'); } catch (e) { toast('Import failed, nothing was changed: ' + e.message); }
        render();
      };
    });
    m.showModal();
  }
  actions.erase = async () => {
    if (!await confirmBox('Delete all data?', 'Every task, session, chapter, paper and review will be permanently removed. Export a backup first.', 'Delete everything', 'DELETE')) return;
    await DB.tx(DB.STORES, s => DB.STORES.forEach(n => s(n).clear()));
    await App.load(); toast('All data deleted. Default setup restored.'); render();
  };
  views.settings = {
    html: () => h`${head('Settings and Backup')}
      <div class="grid">
        <section class="card"><h2>Backup</h2><p>Last export: <b>${C().lastBackup ? new Date(C().lastBackup).toLocaleString('en-GB') : 'never'}</b></p>
          <p class="small muted">Data is saved automatically in this browser on this device only. Clearing site data erases it, so export weekly and keep the file somewhere else.</p>
          <div class="row">${btn('export', 'Export full backup (JSON)', '', 'primary')}<label class="btn">Import / restore<input type="file" id="import" accept=".json,application/json" hidden></label></div><hr>${btn('erase', 'Delete all data', '', 'danger')}</section>
        ${card('Examination, targets, theme', [h`<p>Exam <b>${L.fmt(C().examDate)}</b> · preparation from <b>${L.fmt(C().prepStart)}</b><br>Daily target <b>${C().dailyTarget || 'not set'}</b> · classes ${C().countClasses ? 'count' : 'do not count'} as study hours</p>`, btn('general', 'Edit')])}
        ${card('Subjects, priorities and weekly targets', [...prioritySubjects().map(s => h`<div class="item"><div class="row between"><span>${s.priority}. <b>${s.name}</b> · ${s.weeklyTarget ? s.weeklyTarget + ' h / week' : 'no target'}</span>${btn('subjectEdit', 'Edit', s.id, 'sm')}</div></div>`)])}
        ${card('Fixed weekly timetable', [[...C().timetable].sort((a, b) => a.day - b.day).map(t => h`<div class="item"><div class="row between"><span><b>${DAYS[t.day]}</b> · ${t.title} · ${times(t)}</span>${btn('slotEdit', 'Edit', t.id, 'sm')}</div></div>`), btn('slotAdd', '+ Entry')])}
        ${card('Notifications', [h`<p>Reminders are <b>${C().notify.enabled ? 'on' : 'off'}</b>. They work while the app is open or in a background tab; a closed app cannot remind you.</p><p class="small muted">System permission: ${'Notification' in window ? Notification.permission : 'unsupported'} (optional)</p>`, h`<div class="row">${btn('notifyEdit', 'Customise')}${btn('permission', 'Allow system notifications')}</div>`])}
        ${card('Motivational quotes', [h`<p>${C().showQuote ? `Daily quote on, ${C().quoteCategories.length} categories` : 'Daily quote off'}</p>`, btn('quotePrefs', 'Preferences')])}
      </div>`,
    after: () => { $('#import').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); }; },
  };

  const missing = SECTIONS.filter(s => !views[s[0]]);
  if (missing.length) console.error('Missing views', missing);
})();
