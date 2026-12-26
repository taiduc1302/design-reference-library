/**
 * Schedule kit, plain text input: the part of Mermaid's gantt syntax that describes a schedule in whole days
 * (syntax reference read at mermaid-js/mermaid@ef22d26f0e006097633e95145c004f625708b6da; this parser is original code).
 *
 *   gantt
 *     title Berth 4 renewal
 *     dateFormat YYYY-MM-DD
 *     excludes weekends, 2027-04-02
 *     section Preparation
 *     Site set-up       :done, setup, 2027-03-01, 5d
 *     Dredging          :crit, dredge, after setup, 10d
 *     Berth handed over :milestone, after dredge, 0d
 *
 * What the kit cannot draw is refused with the line number instead of being left out: hours and minutes, until, click,
 * vert, includes and other date formats. Settings that only style Mermaid's own drawing are accepted and have no effect.
 * A line that ends like a task (": …, length or date") is a task, also when its name begins with the word of a setting.
 */
import { ScheduleError, dayNumber, isoDate } from './plan.mjs';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const NO_EFFECT = new RegExp(`^(axisFormat\\s.+|todayMarker\\s.+|tickInterval\\s+\\d+\\s*[a-z]+|weekday\\s+(${DAYS.join('|')})|topAxis|displayMode\\s*:?\\s*\\w+)$`, 'i');
const FIRST = /^(after\s.+|[\w.-]+)$/i;
const LAST = /^(\d+(\.\d+)?(ms|[smhdwMy])|\d{4}-\d\d-\d\d|until\s.+)$/;

/** Text → the input of renderSchedule and resolveSchedule. `extra` adds or replaces top-level fields, for example { today }. */
export function parseSchedule(source, extra = {}) {
  if (typeof source !== 'string') throw new ScheduleError('the schedule must be a text');
  const out = { title: 'Schedule' };
  const groups = [];
  let line = 0; let format = 'YYYY-MM-DD'; let inclusive = false; let weekend = null; let started = false;
  let excluded = null; const holidays = [];
  const fail = (message) => { throw new ScheduleError(`line ${line}: ${message}`); };
  const lines = source.split(/\r\n?|\n/);
  const raws = [];
  // One field alone is a task only behind another task: before the first one "title As of: 2027-03-17" is a title.
  const isTask = (row) => {
    const fields = /^(?!acc(?:Title|Descr)\s*:)[^:]+:(.+)$/i.exec(row)?.[1].split(',').map((f) => f.trim());
    return Boolean(fields) && LAST.test(fields.pop()) && fields.every((f) => FIRST.test(f)) && fields.length + raws.length > 0;
  };
  const setting = (row) => {
    let m;
    if ((m = /^title\s+(.+)$/i.exec(row))) { out.title = m[1]; return true; }
    if ((m = /^accDescr\s*:\s*(.+)$/i.exec(row))) { out.description = m[1]; return true; }
    if (/^accTitle\s*:/i.test(row) || NO_EFFECT.test(row)) return true;
    if ((m = /^dateFormat\s+(.+)$/i.exec(row))) { format = m[1].trim(); if (format !== 'YYYY-MM-DD') fail(`dateFormat ${format} is not supported; write dates as YYYY-MM-DD`); return true; }
    if (/^inclusiveEndDates$/i.test(row)) { inclusive = true; return true; }
    if ((m = /^weekend\s+(friday|saturday)$/i.exec(row))) { weekend = m[1].toLowerCase(); return true; }
    if ((m = /^excludes\s+(.+)$/i.exec(row))) {
      excluded ??= new Set();
      for (const word of m[1].toLowerCase().split(/[\s,]+/).filter(Boolean)) {
        if (word === 'weekends') excluded.add('weekends');
        else if (DAYS.includes(word)) excluded.add(DAYS.indexOf(word) + 1);
        else if (dayNumber(word) !== null) holidays.push(word);
        else fail(`excludes "${word}" is not weekends, a day name or a date`);
      }
      return true;
    }
    if ((m = /^section\s+(.+)$/i.exec(row))) { groups.push({ name: m[1], tasks: [] }); return true; }
    if ((m = /^(click|includes)\b/i.exec(row))) fail(`${m[1]} is not supported`);
    return false;
  };
  for (const raw of lines) {
    line += 1;
    const row = raw.replace(/%%.*$/, '').trim();
    if (!row) continue;
    if (!started && /^gantt$/i.test(row)) { started = true; continue; }
    started = true;
    if (!isTask(row) && setting(row)) continue;
    const m = /^([^:]+):(.+)$/.exec(row);
    if (!m) fail(`"${row.slice(0, 40)}" is neither a setting nor a task ("name :id, start, length")`);
    if (!groups.length) groups.push({ name: null, tasks: [] });
    const task = { name: m[1].trim() };
    groups[groups.length - 1].tasks.push(task);
    raws.push({ task, line, group: groups[groups.length - 1].name, fields: m[2].split(',').map((f) => f.trim()) });
  }

  let previous = null; const own = new Set();
  raws.forEach(({ task, line: at, group, fields }) => {
    line = at;
    if (fields.some((f) => !f)) fail('an empty field between commas');
    const tags = new Set();
    while (fields.length && /^(done|active|crit|milestone|vert)$/i.test(fields[0])) tags.add(fields.shift().toLowerCase());
    if (tags.has('vert')) fail('vert is not supported; use a milestone');
    if (fields.length < 1 || fields.length > 3) fail(`a task has "[id,] [start,] end or length", got ${fields.length} fields`);
    if (fields.length === 3) task.id = fields.shift();
    else if (fields.length === 2 && !/^after\s/i.test(fields[0]) && dayNumber(fields[0]) === null) task.id = fields.shift();
    if (task.id !== undefined && !/^[\w.-]+$/.test(task.id)) fail(`"${task.id}" is not an id (letters, digits, "-", "_" and ".")`);
    // An id of the kit's own holds a "/", which a written one cannot; made of the name, it stays when lines are added.
    if (task.id === undefined) { task.id = `${group ?? ''}/${task.name}`; while (own.has(task.id)) task.id += '-'; own.add(task.id); }
    const [finish, begin] = [fields.pop(), fields.pop()];
    if (/^until\s/i.test(finish)) fail('until is not supported; give an end date or a length');
    let first = null;
    const dated = tags.has('milestone') && dayNumber(finish) !== null;
    if (begin === undefined) {
      if (!previous && !dated) fail('the first task needs a start');
      if (!dated) task.after = previous;
    } else if (/^after\s/i.test(begin)) task.after = begin.split(/\s+/).slice(1);
    else if (dayNumber(begin) !== null) first = begin;
    else fail(`"${begin}" is neither a date (YYYY-MM-DD) nor "after id"`);
    const span = /^(\d+(?:\.\d+)?)(ms|[smhdwMy])$/.exec(finish);
    if (span && !/[dw]/.test(span[2])) fail(`"${finish}": lengths are whole days (5d) or weeks (2w)`);
    const days = span ? Number(span[1]) * (span[2] === 'w' ? 7 : 1) : null;
    if (days !== null && !Number.isInteger(days)) fail(`"${finish}": lengths are whole days`);
    if (days === null && dayNumber(finish) === null) fail(`"${finish}" is neither a date (YYYY-MM-DD) nor a length like 5d`);
    if (tags.has('milestone') || days === 0) {
      if (!tags.has('milestone')) fail('a length of 0d is a milestone; add the tag milestone');
      if (days !== null && days > 1) fail(`"${finish}": a milestone has no length; write 0d`);
      task.milestone = true;
      if (first !== null) task.date = first;
      else if (days === null) task.date = finish;
    } else {
      if (first !== null) task.start = first;
      if (days !== null) task.days = days;
      // Without inclusiveEndDates Mermaid ends a task at the start of the end date: its last day is the day before.
      else task.end = inclusive ? finish : isoDate(dayNumber(finish) - 1);
    }
    if (tags.has('done')) task.done = 1;
    if (tags.has('crit')) task.critical = true;
    previous = task.id;
  });
  if (!raws.length) throw new ScheduleError('the schedule has no task');
  if (excluded || holidays.length) {
    const closed = new Set([...(excluded ?? [])].flatMap((d) => (d === 'weekends' ? (weekend === 'friday' ? [5, 6] : [6, 7]) : [d])));
    const workdays = [1, 2, 3, 4, 5, 6, 7].filter((d) => !closed.has(d));
    if (!workdays.length) throw new ScheduleError('excludes leaves no working day');
    out.calendar = { workdays, holidays };
  }
  const named = groups.filter((g) => g.name !== null || g.tasks.length);
  if (named.length === 1 && named[0].name === null) out.tasks = named[0].tasks;
  else out.groups = named.map((g) => ({ name: g.name ?? out.title, tasks: g.tasks }));
  return { ...out, ...extra };
}
