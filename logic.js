/* logic.js – dates and every calculation. No DOM access. */
const L = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const dow = s => (parse(s).getDay() + 6) % 7; // Monday = 0
  const weekStart = s => addDays(s, -dow(s));
  const range = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 800; d = addDays(d, 1)) out.push(d); return out; };
  const weekDays = ws => range(ws, addDays(ws, 6));
  const fmt = (s, opt = { day: 'numeric', month: 'short', year: 'numeric' }) => parse(s).toLocaleDateString('en-GB', opt);
  const sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);
  const avg = a => a.length ? sum(a) / a.length : null;
  const round = (n, p = 1) => Math.round(n * 10 ** p) / 10 ** p;
  const toMin = t => t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null;
  const plannedMin = s => s.start && s.end ? Math.max(0, toMin(s.end) - toMin(s.start)) : 0;
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;

  /* ---------- study time ---------- */
  // One entry per block of recorded study. Papers are not added here (log their time on the Paper Day session).
  const studyLog = (data, cfg) => [
    ...data.sessions.filter(s => s.actualMin > 0 && (s.status === 'completed' || s.status === 'partial') && (cfg.countClasses || s.type !== 'class'))
      .map(s => ({ date: s.date, subject: s.subject, activity: s.type, min: s.actualMin })),
    ...data.tasks.filter(t => t.actualMin > 0 && t.countTime !== false)
      .map(t => ({ date: t.date, subject: t.subject, activity: 'task', min: t.actualMin })),
  ];
  const minutes = (log, from, to, subject) => sum(log.filter(e => e.date >= from && e.date <= to && (!subject || e.subject === subject)), e => e.min);

  /* ---------- tasks ---------- */
  const score = (tasks, weights) => {
    const total = sum(tasks, t => weights[t.priority] || 1);
    return total ? Math.round(sum(tasks.filter(t => t.status === 'completed'), t => weights[t.priority] || 1) / total * 100) : null;
  };
  const rating = p => p === null ? 'No tasks set' : p >= 85 ? 'Excellent' : p >= 65 ? 'Good' : p >= 40 ? 'Fair' : 'Low';
  const isOpen = t => t.status !== 'completed' && !t.carriedTo;
  const isOverdue = (t, now = today()) => isOpen(t) && (t.deadline || t.date) < now;

  // Consecutive days with recorded study or a completed task. Today not yet recorded does not break it.
  const streak = (log, tasks, now = today()) => {
    const active = new Set([...log.map(e => e.date), ...tasks.filter(t => t.status === 'completed').map(t => t.date)]);
    let d = active.has(now) ? now : addDays(now, -1), n = 0;
    while (active.has(d)) { n++; d = addDays(d, -1); }
    return n;
  };

  /* ---------- syllabus ---------- */
  const completion = c => Math.round(c.theory * 0.4 + c.practice * 0.35 + c.revision * 0.25);
  const recentMark = c => avg([...c.assessments].sort((a, b) => a.date.localeCompare(b.date)).slice(-3).map(a => a.mark));
  const mastered = (c, cfg) => c.theory >= 100 && c.revision >= cfg.masteryRevision && c.assessments.length > 0 && recentMark(c) >= cfg.masteryMark;
  const STATUS = { not_started: 'Not started', learning: 'Learning', practising: 'Practising', revision: 'Revision', mastered: 'Mastered' };
  const status = (c, cfg) => {
    if (mastered(c, cfg)) return 'mastered';
    if (c.manualStatus && c.manualStatus !== 'mastered' && STATUS[c.manualStatus]) return c.manualStatus;
    if (c.revision > 0 || (c.theory >= 100 && c.practice >= 100)) return 'revision';
    if (c.practice > 0 || c.theory >= 100) return 'practising';
    if (c.theory > 0 || c.assessments.length) return 'learning';
    return 'not_started';
  };
  const finished = (c, cfg) => completion(c) === 100 || mastered(c, cfg);
  const syllabus = chapters => chapters.length ? Math.round(avg(chapters.map(completion))) : null;
  // Mean of the subjects; a subject with no chapters counts as 0. Null until any chapter exists.
  const overall = (chapters, subjects) => chapters.length ? Math.round(avg(subjects.map(s => syllabus(chapters.filter(c => c.subject === s.id)) || 0))) : null;
  const revisionNeeds = (chapters, cfg) => chapters.map(c => {
    const why = [], m = recentMark(c);
    if (m !== null && m < cfg.masteryMark) why.push(`recent assessments average ${Math.round(m)}%`);
    if (c.theory >= 100 && c.revision < 50) why.push(`theory done but revision only ${c.revision}%`);
    return { c, why };
  }).filter(x => x.why.length);

  /* ---------- papers ---------- */
  const paperPct = p => round(p.marks / p.total * 100);
  const byDate = (a, b) => a.date.localeCompare(b.date) || (a.created || 0) - (b.created || 0);
  // Change versus the previous attempt of the same subject and paper type.
  const paperChange = (p, papers) => {
    const same = papers.filter(x => x.subject === p.subject && x.type === p.type).sort(byDate);
    const i = same.findIndex(x => x.id === p.id);
    return i > 0 ? round(paperPct(p) - paperPct(same[i - 1])) : null;
  };
  // Average of the newer half minus average of the older half.
  const improvement = papers => {
    if (papers.length < 2) return null;
    const s = [...papers].sort(byDate).map(paperPct), h = Math.floor(s.length / 2);
    return round(avg(s.slice(-h)) - avg(s.slice(0, h)));
  };

  /* ---------- weekly summary ---------- */
  const weekSummary = (data, cfg, ws, now = today()) => {
    const we = addDays(ws, 6), inWeek = x => x.date >= ws && x.date <= we;
    const log = studyLog(data, cfg).filter(inWeek);
    const sessions = data.sessions.filter(s => inWeek(s) && (cfg.countClasses || s.type !== 'class'));
    const tasks = data.tasks.filter(inWeek);
    const due = tasks.filter(t => t.date <= now);
    const papers = data.papers.filter(inWeek).sort(byDate);
    const days = weekDays(ws).map(d => ({ date: d, min: minutes(log, d, d) }));
    const best = days.filter(d => d.min > 0).sort((a, b) => b.min - a.min)[0] || null;
    const subjects = cfg.subjects.map(s => {
      const target = s.weeklyTarget || 0, hours = minutes(log, ws, we, s.id) / 60;
      const chs = data.chapters.filter(c => c.subject === s.id);
      // Syllabus change: latest logged value in or before this week minus the latest before it.
      const change = sum(chs, c => {
        const rows = data.progress.filter(p => p.chapterId === c.id).sort(byDate);
        const end = rows.filter(p => p.date <= we).pop(), before = rows.filter(p => p.date < ws).pop();
        return end ? end.value - (before ? before.value : 0) : 0;
      });
      return { id: s.id, name: s.name, hours, target, ratio: target ? hours / target : null, gain: chs.length ? round(change / chs.length) : null };
    });
    const withTarget = subjects.filter(s => s.target);
    const weakest = !log.length ? null : (withTarget.length ? [...withTarget].sort((a, b) => a.ratio - b.ratio)[0] : [...subjects].sort((a, b) => a.hours - b.hours)[0]);
    const done = tasks.filter(t => t.status === 'completed');
    const achievements = [];
    if (done.length) achievements.push(`${done.length} task${done.length > 1 ? 's' : ''} completed${done.some(t => t.priority === 'high') ? `, ${done.filter(t => t.priority === 'high').length} of them high priority` : ''}.`);
    subjects.filter(s => s.target && s.hours >= s.target).forEach(s => achievements.push(`${s.name} weekly target met.`));
    subjects.filter(s => s.gain > 0).forEach(s => achievements.push(`${s.name} syllabus up ${s.gain} points.`));
    papers.forEach(p => { if (paperChange(p, data.papers) > 0) achievements.push(`${p.name}: improved by ${paperChange(p, data.papers)} points.`); });
    const outstanding = [
      ...tasks.filter(t => t.status !== 'completed').map(t => `Task: ${t.title}${t.carriedTo ? ' (carried forward)' : ''}`),
      ...sessions.filter(s => s.status === 'missed').map(s => `Missed session: ${s.title}, ${fmt(s.date, { weekday: 'short' })}`),
      ...subjects.filter(s => s.target && s.hours < s.target).map(s => `${s.name}: ${round(s.target - s.hours)} h short of target`),
    ];
    return {
      ws, we, planned: sum(sessions, plannedMin) / 60, actual: sum(log, e => e.min) / 60,
      completed: done.length, total: tasks.length,
      missed: tasks.filter(t => t.status === 'missed' || (t.date < now && t.status !== 'completed')).length,
      productivity: score(due, cfg.weights), subjects, papers, best, weakest, achievements, outstanding,
    };
  };

  return { iso, parse, today, addDays, diffDays, dow, weekStart, range, weekDays, fmt, sum, avg, round, toMin, plannedMin, pct, studyLog, minutes, score, rating, isOpen, isOverdue, streak, completion, recentMark, mastered, STATUS, status, finished, syllabus, overall, revisionNeeds, paperPct, byDate, paperChange, improvement, weekSummary };
})();
