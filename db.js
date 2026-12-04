/* db.js – IndexedDB storage and backup validation */
const DB = (() => {
  const NAME = 'al-command-centre', VERSION = 1;
  const STORES = ['meta', 'sessions', 'weeks', 'tasks', 'chapters', 'papers', 'reviews', 'milestones', 'quotes', 'progress'];
  let db;
  const open = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => STORES.forEach(s => {
      if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
    });
    req.onsuccess = () => { db = req.result; db.onversionchange = () => db.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  // Run a set of writes atomically: all succeed or none do.
  const tx = (stores, fn) => new Promise((resolve, reject) => {
    const t = db.transaction(stores, 'readwrite');
    t.oncomplete = () => resolve();
    t.onerror = t.onabort = () => reject(t.error || new Error('Storage write failed'));
    try { fn(name => t.objectStore(name)); } catch (e) { t.abort(); reject(e); }
  });
  const all = store => new Promise((resolve, reject) => {
    const r = db.transaction(store).objectStore(store).getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const loadAll = async () => {
    const out = {};
    for (const s of STORES) out[s] = await all(s);
    return out;
  };

  /* ---------- import validation ---------- */
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const str = v => typeof v === 'string';
  const date = v => str(v) && DATE.test(v) && !isNaN(Date.parse(v));
  const optDate = v => v === '' || v === undefined || date(v);
  const optTime = v => v === '' || v === undefined || (str(v) && TIME.test(v));
  const num = (lo, hi) => v => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const RULES = {
    meta: {},
    sessions: { date, title: str, start: optTime, end: optTime, actualMin: num(0, 1440), status: v => ['planned', 'completed', 'partial', 'missed'].includes(v) },
    weeks: {},
    tasks: { date, title: str, deadline: optDate, estMin: num(0, 1440), actualMin: num(0, 1440), priority: v => ['high', 'medium', 'low'].includes(v), status: v => ['pending', 'in_progress', 'completed', 'partial', 'missed'].includes(v) },
    chapters: { name: str, subject: str, order: num(-1e9, 1e9), theory: num(0, 100), practice: num(0, 100), revision: num(0, 100), subtopics: v => Array.isArray(v) && v.every(isObj), assessments: v => Array.isArray(v) && v.every(a => isObj(a) && date(a.date) && num(0, 100)(a.mark)) },
    papers: { date, name: str, subject: str, marks: num(0, 1e5), total: num(0.01, 1e5), allotted: num(0, 1440), taken: num(0, 1440) },
    reviews: {},
    milestones: { title: str, start: date, end: date, percent: num(0, 100) },
    quotes: { text: str, category: str },
    progress: { date, subject: str, value: num(0, 100) },
  };
  // Returns { ok, errors, data, counts }. Nothing is written here.
  const validateBackup = obj => {
    const errors = [];
    if (!isObj(obj) || obj.app !== NAME || !isObj(obj.data)) return { ok: false, errors: ['This file is not an A/L Command Centre backup.'] };
    if (obj.version !== VERSION) return { ok: false, errors: ['This backup was made by an unsupported version.'] };
    const data = {}, counts = {};
    for (const s of STORES) {
      const rows = obj.data[s];
      if (!Array.isArray(rows)) { errors.push(`Missing section "${s}".`); continue; }
      const seen = new Set();
      rows.forEach((r, i) => {
        if (!isObj(r) || !str(r.id) || !/^[\w:.-]{1,100}$/.test(r.id) || seen.has(r.id)) return errors.push(`${s} record ${i + 1}: invalid or duplicate id.`);
        seen.add(r.id);
        for (const [k, test] of Object.entries(RULES[s])) if (!test(r[k])) errors.push(`${s} record ${i + 1}: invalid "${k}".`);
      });
      data[s] = rows;
      counts[s] = rows.length;
    }
    const cfg = data.meta && data.meta.find(m => m.id === 'settings');
    if (!errors.length && (!cfg || !date(cfg.examDate) || !date(cfg.prepStart) || !Array.isArray(cfg.subjects) || !Array.isArray(cfg.timetable) || !isObj(cfg.weights) || !cfg.subjects.every(isObj) || !cfg.timetable.every(isObj) || !Array.isArray(cfg.favourites) || !Array.isArray(cfg.quoteCategories))) errors.push('Settings are missing or damaged.');
    return { ok: !errors.length, errors: errors.slice(0, 8), data, counts };
  };

  return { NAME, VERSION, STORES, open, tx, loadAll, validateBackup };
})();
