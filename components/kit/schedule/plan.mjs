/**
 * Schedule kit, the arithmetic: whole-day dates, a work calendar, finish-to-start links with lag, float and the
 * critical path. No DOM and no time zone: a date is a "YYYY-MM-DD" text and a day number, never a local Date.
 *
 * Conventions
 *   - `end` is the last day of the task, counted in. A one-day task starts and ends on the same date.
 *   - `days` are working days of the calendar; without a calendar every day is a working day.
 *   - A milestone is reached at the end of its date. What follows it starts on the next working day.
 *   - `after` means: starts on the first working day after all the named tasks have ended, plus `lag` working days.
 *   - `start` together with `after` and `days` means "not earlier than". A `date` of a milestone is fixed, like `start` with `end`.
 */
export class ScheduleError extends TypeError {
  constructor(message) { super(message); this.name = 'ScheduleError'; }
}
const fail = (path, message) => { throw new ScheduleError(`${path} ${message}`); };
const show = (v) => (v === undefined ? 'nothing' : typeof v === 'number' || typeof v === 'bigint' ? String(v) : (JSON.stringify(v) ?? String(v)).slice(0, 40));

export const LIMITS = Object.freeze({ tasks: 400, years: 30, days: 5000 });
const DAY = 864e5;

/** "2027-03-01" → day number (days since 1970-01-01); null for anything that is not a real date. */
export function dayNumber(text) {
  const m = typeof text === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  if (!m) return null;
  const n = Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY;
  return isoDate(n) === text ? n : null;
}
/** Day number → "2027-03-01". */
export const isoDate = (n) => new Date(n * DAY).toISOString().slice(0, 10);
/** Day number → 1 (Monday) to 7 (Sunday). */
export const weekday = (n) => ((n + 3) % 7 + 7) % 7 + 1;

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function known(value, path, keys) {
  for (const k of Object.keys(value)) if (!keys.includes(k)) fail(path ? `${path}.${k}` : k, `is not a field here; use ${keys.join(', ')}`);
}
function date(value, path) {
  const n = dayNumber(value);
  if (n === null) fail(path, `must be a date like "2027-03-01", got ${show(value)}`);
  return n;
}
function text(value, path) {
  if (typeof value !== 'string' || !value.trim()) fail(path, `must be a text, got ${show(value)}`);
  return value.trim();
}
function count(value, path, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) fail(path, `must be a whole number from ${min} to ${max}, got ${show(value)}`);
  return value;
}
function flag(value, path) {
  if (value !== undefined && typeof value !== 'boolean') fail(path, `must be true or false, got ${show(value)}`);
  return value === true;
}

/**
 * Work calendar. `index(n)` counts the working days before day n, `at(i)` is the day of working day i. Both count from `origin`.
 */
function workCalendar(input, origin) {
  if (input !== undefined && !plain(input)) fail('calendar', `must be an object with workdays and holidays, got ${show(input)}`);
  known(input ?? {}, 'calendar', ['workdays', 'holidays']);
  const workdays = input?.workdays ?? [1, 2, 3, 4, 5, 6, 7];
  if (!Array.isArray(workdays) || !workdays.length) fail('calendar.workdays', 'must be a list of days, 1 (Monday) to 7 (Sunday), with at least one');
  workdays.forEach((d, i) => count(d, `calendar.workdays[${i}]`, 1, 7));
  if (input?.holidays !== undefined && !Array.isArray(input.holidays)) fail('calendar.holidays', 'must be a list of dates');
  const holidays = new Set((input?.holidays ?? []).map((d, i) => date(d, `calendar.holidays[${i}]`)));
  const open = new Set(workdays);
  const works = (n) => open.has(weekday(n)) && !holidays.has(n);
  const list = [];
  let next = origin;
  const last = origin + LIMITS.years * 366;
  const step = () => {
    if (next > last) fail('tasks', `run past ${isoDate(last)}: a schedule covers at most ${LIMITS.years} years`);
    if (works(next)) list.push(next);
    next += 1;
  };
  return {
    days: input === undefined ? null : { workdays: [...open].sort(), holidays: [...holidays].sort((a, b) => a - b).map(isoDate) },
    at(i) { while (list.length <= i) step(); return list[i]; },
    index(n) {
      while (next < n) step();
      let lo = 0; let hi = list.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < n) lo = mid + 1; else hi = mid; }
      return lo;
    },
  };
}

const TASK_FIELDS = ['id', 'name', 'start', 'end', 'days', 'after', 'lag', 'milestone', 'date', 'done', 'critical', 'baseline', 'note'];

function readTask(t, path, taken) {
  if (!plain(t)) fail(path, `must be an object, got ${show(t)}`);
  known(t, path, TASK_FIELDS);
  const task = { name: text(t.name, `${path}.name`), path, milestone: flag(t.milestone, `${path}.milestone`), critical: flag(t.critical, `${path}.critical`), flagged: t.critical !== undefined, note: t.note === undefined ? null : text(t.note, `${path}.note`) };
  if (t.id !== undefined) {
    task.id = text(t.id, `${path}.id`);
    if (taken.has(task.id)) fail(`${path}.id`, `${show(task.id)} is already the id of "${taken.get(task.id).name}"`);
    taken.set(task.id, task);
  }
  const after = t.after === undefined ? [] : Array.isArray(t.after) ? t.after : [t.after];
  task.after = [...new Set(after.map((id, i) => text(id, Array.isArray(t.after) ? `${path}.after[${i}]` : `${path}.after`)))];
  task.lag = t.lag === undefined ? 0 : count(t.lag, `${path}.lag`, 0, LIMITS.days);
  if (task.lag && !task.after.length) fail(`${path}.lag`, 'needs after: it is the wait behind another task');
  if (t.done !== undefined && (typeof t.done !== 'number' || !(t.done >= 0 && t.done <= 1))) fail(`${path}.done`, `must be a share from 0 to 1, got ${show(t.done)}`);
  task.done = t.done ?? null;
  if (t.baseline !== undefined) {
    if (!plain(t.baseline)) fail(`${path}.baseline`, 'must be an object with start and end');
    known(t.baseline, `${path}.baseline`, ['start', 'end']);
    task.baseline = { start: date(t.baseline.start, `${path}.baseline.start`), end: date(t.baseline.end, `${path}.baseline.end`) };
    if (task.baseline.end < task.baseline.start) fail(`${path}.baseline.end`, 'is before its start');
  } else task.baseline = null;
  if (task.milestone) {
    for (const k of ['start', 'end', 'days']) if (t[k] !== undefined) fail(`${path}.${k}`, 'does not belong to a milestone; give date or after');
    task.date = t.date === undefined ? null : date(t.date, `${path}.date`);
    if (task.date === null && !task.after.length) fail(path, `("${task.name}") needs a date or after`);
    return task;
  }
  if (t.date !== undefined) fail(`${path}.date`, 'belongs to a milestone; a task has start and end or days');
  task.start = t.start === undefined ? null : date(t.start, `${path}.start`);
  task.end = t.end === undefined ? null : date(t.end, `${path}.end`);
  task.days = t.days === undefined ? null : count(t.days, `${path}.days`, 1, LIMITS.days);
  if (task.start === null && !task.after.length) fail(path, `("${task.name}") needs a start or after`);
  if ((task.end === null) === (task.days === null)) fail(path, `("${task.name}") needs either end or days${task.end === null ? '' : ', not both'}`);
  if (task.start !== null && task.end !== null && task.end < task.start) fail(`${path}.end`, `${isoDate(task.end)} is before the start ${isoDate(task.start)}`);
  return task;
}

/** Tasks in an order where every task stands behind the ones it follows; a ring of links is refused by name. */
function inOrder(tasks) {
  const state = new Map();
  const order = [];
  for (const root of tasks) {
    const stack = [[root, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [task, i] = top;
      if (i === 0) { if (state.get(task) === 'done') { stack.pop(); continue; } state.set(task, 'open'); }
      if (i === task.before.length) { state.set(task, 'done'); order.push(task); stack.pop(); continue; }
      top[1] += 1;
      const next = task.before[i];
      if (state.get(next) === 'open') {
        const ring = stack.map(([t]) => t); const from = ring.indexOf(next);
        fail(`${next.path}.after`, `makes a ring: ${[...ring.slice(from), next].map((t) => `"${t.name}"`).join(' follows ')}`);
      }
      if (state.get(next) !== 'done') stack.push([next, 0]);
    }
  }
  return order;
}

/**
 * Works out every date. Input: see README.md. Returns plain data:
 * { title, description, start, finish, today, calendar: { workdays, holidays } or null, groups: [{ name, tasks }], tasks } where each task has
 * { id, name, group, start, end, days, milestone, done, critical, float, after: [ids], afterNames, lag, baseline, note }.
 * `days` and `float` are working days; `float` is how long the task can slip before the last task ends later or a fixed
 * date behind it no longer holds.
 */
export function resolveSchedule(input) {
  if (!plain(input)) fail('input', `must be an object, got ${show(input)}`);
  known(input, '', ['title', 'description', 'calendar', 'today', 'criticalPath', 'groups', 'tasks']);
  if ((input.groups === undefined) === (input.tasks === undefined)) fail('input', 'needs either groups or tasks');
  const title = text(input.title, 'title');
  const description = input.description === undefined ? null : text(input.description, 'description');
  const today = input.today === undefined ? null : date(input.today, 'today');
  const criticalPath = flag(input.criticalPath, 'criticalPath');
  const taken = new Map();
  const list = (v, path) => (Array.isArray(v) ? v : fail(path, `must be a list, got ${show(v)}`));
  const groups = input.tasks !== undefined
    ? [{ name: null, tasks: list(input.tasks, 'tasks').map((t, i) => readTask(t, `tasks[${i}]`, taken)) }]
    : list(input.groups, 'groups').map((g, i) => {
      if (!plain(g)) fail(`groups[${i}]`, `must be an object with name and tasks, got ${show(g)}`);
      known(g, `groups[${i}]`, ['name', 'tasks']);
      return { name: text(g.name, `groups[${i}].name`), tasks: list(g.tasks, `groups[${i}].tasks`).map((t, j) => readTask(t, `groups[${i}].tasks[${j}]`, taken)) };
    });
  const tasks = groups.flatMap((g) => g.tasks);
  if (tasks.length > LIMITS.tasks) fail('tasks', `are ${tasks.length}; one chart holds at most ${LIMITS.tasks}`);
  // Ids for tasks without one: internal, never shown, never equal to a given id, and the same when tasks are added around them.
  for (const g of groups) g.tasks.forEach((t) => { if (!t.id) { let id = `${g.name ?? ''}/${t.name}`; while (taken.has(id)) id += '-'; t.id = id; taken.set(id, t); } });
  for (const t of tasks) {
    t.before = t.after.map((id) => taken.get(id) ?? fail(`${t.path}.after`, `names ${show(id)}, which is the id of no task`));
    t.next = [];
    if (criticalPath && t.flagged) fail(`${t.path}.critical`, 'cannot be given together with criticalPath: true, which works it out');
  }
  for (const t of tasks) for (const b of t.before) b.next.push(t);
  const given = tasks.flatMap((t) => [['start', t.start], ['date', t.date], ['end', t.end], ['baseline.start', t.baseline?.start], ['baseline.end', t.baseline?.end]].filter(([, n]) => typeof n === 'number').map(([k, n]) => ({ n, path: `${t.path}.${k}`, starts: k === 'start' || k === 'date' }))).sort((a, b) => a.n - b.n);
  const order = inOrder(tasks);
  if (!tasks.length) return { title, description, start: null, finish: null, today: today === null ? null : isoDate(today), calendar: workCalendar(input.calendar, 0).days, criticalPath, groups: groups.map((g) => ({ name: g.name, tasks: [] })), tasks: [] };
  const [early, late] = [given[0], given[given.length - 1]];
  if (late.n - early.n > LIMITS.years * 366) fail(early.path, `${isoDate(early.n)} and ${late.path} ${isoDate(late.n)} are too far apart: a schedule covers at most ${LIMITS.years} years`);
  const cal = workCalendar(input.calendar, given.find((d) => d.starts).n);

  // Forward: es and ef are counts of working days since the first date, so weekends and holidays drop out of the sums.
  const tooEarly = (t, field) => {
    const last = t.before.reduce((a, b) => (b.ef > a.ef ? b : a));
    fail(`${t.path}.${field}`, `${isoDate(t[field])} is too early: "${last.name}" ends on ${isoDate(last.n1)}${t.lag ? ` and lag is ${t.lag}` : ''}`);
  };
  for (const t of order) {
    const ready = t.before.length ? Math.max(...t.before.map((b) => b.ef)) + t.lag : 0;
    if (t.milestone) {
      const behind = t.before.length ? (t.lag ? cal.at(ready - 1) : Math.max(...t.before.map((b) => b.n1))) : -Infinity;
      if (t.date !== null && behind > t.date) tooEarly(t, 'date');
      t.n0 = t.n1 = t.date ?? behind;
      t.es = t.ef = Math.max(ready, cal.index(t.n1 + 1));
      t.work = 0;
      continue;
    }
    const wanted = t.start === null ? ready : cal.index(t.start);
    if (t.end !== null) {
      if (t.start !== null && t.before.length && ready > wanted) tooEarly(t, 'start');
      t.n0 = t.start ?? cal.at(ready);
      t.n1 = t.end;
      if (t.n1 < t.n0) fail(`${t.path}.end`, `${isoDate(t.n1)} is before the start ${isoDate(t.n0)} that after gives`);
      t.es = t.start === null ? ready : wanted;
      t.ef = Math.max(t.es, cal.index(t.n1 + 1));
      t.work = t.ef - t.es;
    } else {
      t.es = Math.max(ready, wanted);
      t.ef = t.es + t.days;
      t.n0 = cal.at(t.es);
      t.n1 = cal.at(t.ef - 1);
      t.work = t.days;
    }
  }
  // Backward: the latest finish that does not move the end of the schedule. A fixed start or date does not move at all, and
  // a task with only its end fixed gets shorter, down to one day, before it holds up what stands in front of it.
  const end = Math.max(...tasks.map((t) => t.ef));
  for (const t of [...order].reverse()) {
    t.lf = t.next.length ? Math.min(...t.next.map((s) => s.ls - s.lag)) : end;
    t.float = t.lf - t.ef;
    const fixed = t.milestone ? t.date !== null : t.end !== null;
    t.ls = !fixed ? t.lf - (t.ef - t.es) : t.milestone || t.start !== null ? t.es : Math.max(t.es, t.ef - 1);
  }
  const out = new Map(tasks.map((t) => [t, {
    id: t.id, name: t.name, group: null, start: isoDate(t.n0), end: isoDate(t.n1), days: t.work, milestone: t.milestone, done: t.done,
    critical: criticalPath ? t.float === 0 : t.critical, float: t.float, after: t.before.map((b) => b.id), afterNames: t.before.map((b) => b.name), lag: t.lag,
    baseline: t.baseline && { start: isoDate(t.baseline.start), end: isoDate(t.baseline.end) }, note: t.note,
  }]));
  const resolved = groups.map((g) => ({ name: g.name, tasks: g.tasks.map((t) => Object.assign(out.get(t), { group: g.name })) }));
  return {
    title, description, start: isoDate(Math.min(...tasks.map((t) => t.n0))), finish: isoDate(Math.max(...tasks.map((t) => t.n1))),
    today: today === null ? null : isoDate(today), calendar: cal.days, criticalPath, groups: resolved, tasks: resolved.flatMap((g) => g.tasks),
  };
}
