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
 */
import { ScheduleError, dayNumber, isoDate } from './plan.mjs';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const NO_EFFECT = /^(axisFormat|tickInterval|todayMarker|weekday|topAxis|displayMode)\b/i;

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
  for (const raw of lines) {
    line += 1;
    const row = raw.replace(/%%.*$/, '').trim();
    if (!row) continue;
    if (!started && /^gantt$/i.test(row)) { started = true; continue; }
    started = true;
    let m;
    if ((m = /^title\s+(.+)$/i.exec(row))) { out.title = m[1]; continue; }
    if ((m = /^accDescr\s*:\s*(.+)$/i.exec(row))) { out.description = m[1]; continue; }
    if ((m = /^accTitle\s*:/i.exec(row)) || NO_EFFECT.test(row)) continue;
    if ((m = /^dateFormat\s+(.+)$/i.exec(row))) { format = m[1].trim(); if (format !== 'YYYY-MM-DD') fail(`dateFormat ${format} is not supported; write dates as YYYY-MM-DD`); continue; }
    if (/^inclusiveEndDates$/i.test(row)) { inclusive = true; continue; }
    if ((m = /^weekend\s+(friday|saturday)$/i.exec(row))) { weekend = m[1].toLowerCase(); continue; }
    if ((m = /^excludes\s+(.+)$/i.exec(row))) {
      excluded ??= new Set();
      for (const word of m[1].toLowerCase().split(/[\s,]+/).filter(Boolean)) {
        if (word === 'weekends') excluded.add('weekends');
        else if (DAYS.includes(word)) excluded.add(DAYS.indexOf(word) + 1);
        else if (dayNumber(word) !== null) holidays.push(word);
        else fail(`excludes "${word}" is not weekends, a day name or a date`);
      }
      continue;
    }
    if ((m = /^section\s+(.+)$/i.exec(row))) { groups.push({ name: m[1], tasks: [] }); continue; }
    if ((m = /^(click|includes)\b/i.exec(row))) fail(`${m[1]} is not supported`);
    m = /^([^:]+):(.+)$/.exec(row);
    if (!m) fail(`"${row.slice(0, 40)}" is neither a setting nor a task ("name :id, start, length")`);
    if (!groups.length) groups.push({ name: null, tasks: [] });
    const task = { name: m[1].trim() };
    groups[groups.length - 1].tasks.push(task);
    raws.push({ task, line, fields: m[2].split(',').map((f) => f.trim()) });
  }

  let previous = null;
  raws.forEach(({ task, line: at, fields }, i) => {
    line = at;
    if (fields.some((f) => !f)) fail('an empty field between commas');
    const tags = new Set();
    while (fields.length && /^(done|active|crit|milestone|vert)$/i.test(fields[0])) tags.add(fields.shift().toLowerCase());
    if (tags.has('vert')) fail('vert is not supported; use a milestone');
    if (fields.length < 1 || fields.length > 3) fail(`a task has "[id,] [start,] end or length", got ${fields.length} fields`);
    if (fields.length === 3) task.id = fields.shift();
    else if (fields.length === 2 && !/^after\s/i.test(fields[0]) && dayNumber(fields[0]) === null) task.id = fields.shift();
    task.id ??= `line-${at}`;
    if (!/^[\w.-]+$/.test(task.id)) fail(`"${task.id}" is not an id (letters, digits, "-", "_" and ".")`);
    const [finish, begin] = [fields.pop(), fields.pop()];
    if (/^until\s/i.test(finish)) fail('until is not supported; give an end date or a length');
    let first = null;
    if (begin === undefined) {
      if (!previous) fail('the first task needs a start');
      task.after = previous;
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
