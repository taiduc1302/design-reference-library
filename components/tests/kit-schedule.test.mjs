import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveSchedule, parseSchedule, renderSchedule, mountSchedule, axisTicks, ScheduleError, EXAMPLE_SCHEDULE, LABELS } from '../kit/schedule/index.mjs';
import { dayNumber, isoDate, weekday } from '../kit/schedule/plan.mjs';

const WEEK = { workdays: [1, 2, 3, 4, 5] };
const plan = (tasks, more = {}) => resolveSchedule({ title: 'T', tasks, ...more });
const dates = (p) => Object.fromEntries(p.tasks.map((t) => [t.id, [t.start, t.end]]));
const refused = (tasks, message, more) => assert.throws(() => plan(tasks, more), (e) => e instanceof ScheduleError && message.test(e.message));

test('dates: real days only, Monday is 1, no time zone', () => {
  assert.equal(dayNumber('1970-01-01'), 0); assert.equal(isoDate(dayNumber('2028-02-29')), '2028-02-29');
  for (const bad of ['2027-02-29', '2027-13-01', '2027-1-1', '27-01-01', '', null, 20270101, new Date()]) assert.equal(dayNumber(bad), null, String(bad));
  assert.equal(weekday(dayNumber('2027-03-01')), 1); assert.equal(weekday(dayNumber('2027-03-07')), 7); assert.equal(weekday(dayNumber('1969-12-31')), 3);
});

test('without a calendar every day counts; the end is the last day of the task', () => {
  const p = plan([{ id: 'a', name: 'A', start: '2027-03-01', days: 7 }, { id: 'b', name: 'B', after: 'a', days: 1 }]);
  assert.deepEqual(dates(p), { a: ['2027-03-01', '2027-03-07'], b: ['2027-03-08', '2027-03-08'] });
});

test('worked by hand: weekends and Good Friday to Easter Monday 2027 fall out of lengths and lags', () => {
  // March 2027: Monday 1, 8, 15, 22, 29. Holidays Friday 26 and Monday 29.
  const p = plan([
    { id: 'a', name: 'A', start: '2027-03-22', days: 5 }, // Mon 22 to Thu 25 is four days, the fifth is Tue 30
    { id: 'b', name: 'B', after: 'a', lag: 2, days: 2 }, // waits Wed 31 and Thu 1, works Fri 2 and Mon 5
    { id: 'c', name: 'C', start: '2027-03-27', days: 1 }, // a Saturday start moves to Tue 30
  ], { calendar: { ...WEEK, holidays: ['2027-03-26', '2027-03-29'] } });
  assert.deepEqual(dates(p), { a: ['2027-03-22', '2027-03-30'], b: ['2027-04-02', '2027-04-05'], c: ['2027-03-30', '2027-03-30'] });
});

test('worked by hand: float and the critical path of a small network', () => {
  // a 3 → b 5 → d 2 is ten days; a 3 → c 4 → d 2 is nine, so c can slip one day; e 1 stands alone and can slip nine.
  const p = plan([
    { id: 'a', name: 'A', start: '2027-03-01', days: 3 }, { id: 'b', name: 'B', after: 'a', days: 5 }, { id: 'c', name: 'C', after: 'a', days: 4 },
    { id: 'd', name: 'D', after: ['b', 'c'], days: 2 }, { id: 'e', name: 'E', start: '2027-03-01', days: 1 }, { id: 'm', name: 'M', after: 'd', milestone: true },
  ], { calendar: WEEK, criticalPath: true });
  assert.deepEqual(p.tasks.map((t) => [t.id, t.float, t.critical]), [['a', 0, true], ['b', 0, true], ['c', 1, false], ['d', 0, true], ['e', 9, false], ['m', 0, true]]);
  assert.equal(p.finish, '2027-03-12');
});

test('float means what it says: a task longer by its float leaves the finish alone, by one day more moves it', () => {
  const finish = (id, more) => {
    const input = structuredClone(EXAMPLE_SCHEDULE);
    const t = input.groups.flatMap((g) => g.tasks).find((k) => k.id === id);
    t.days += more;
    return resolveSchedule(input).finish;
  };
  const p = resolveSchedule(EXAMPLE_SCHEDULE);
  let checked = 0;
  for (const t of p.tasks.filter((k) => !k.milestone)) {
    assert.equal(finish(t.id, t.float), p.finish, `${t.id} by ${t.float}`);
    assert.ok(finish(t.id, t.float + 1) > p.finish, `${t.id} by ${t.float + 1}`);
    checked += 1;
  }
  assert.equal(checked, 8);
});

test('a milestone stands on the last day of what it follows; the next task starts the working day after', () => {
  const p = plan([
    { id: 'a', name: 'A', start: '2027-03-01', days: 5 }, { id: 'm', name: 'M', after: 'a', milestone: true }, { id: 'b', name: 'B', after: 'm', days: 1 },
    { id: 'w', name: 'W', start: '2027-03-06', end: '2027-03-07' }, { id: 'n', name: 'N', after: 'w', milestone: true }, { id: 'l', name: 'L', after: 'a', lag: 2, milestone: true },
    { id: 'f', name: 'F', date: '2027-03-20', milestone: true }, { id: 'g', name: 'G', after: 'f', days: 1 },
  ], { calendar: WEEK });
  assert.deepEqual(dates(p), {
    a: ['2027-03-01', '2027-03-05'], m: ['2027-03-05', '2027-03-05'], b: ['2027-03-08', '2027-03-08'], w: ['2027-03-06', '2027-03-07'], n: ['2027-03-07', '2027-03-07'],
    l: ['2027-03-09', '2027-03-09'], f: ['2027-03-20', '2027-03-20'], g: ['2027-03-22', '2027-03-22'],
  });
  assert.equal(p.tasks.find((t) => t.id === 'w').days, 0, 'weekend work holds no working day');
});

test('start with after and days means not earlier than; with a fixed end a late predecessor is refused', () => {
  const a = { id: 'a', name: 'A', start: '2027-03-01', days: 5 };
  assert.deepEqual(dates(plan([a, { id: 'b', name: 'B', after: 'a', start: '2027-03-20', days: 1 }, { id: 'c', name: 'C', after: 'a', start: '2027-03-02', days: 1 }])), { a: ['2027-03-01', '2027-03-05'], b: ['2027-03-20', '2027-03-20'], c: ['2027-03-06', '2027-03-06'] });
  refused([a, { name: 'B', after: 'a', start: '2027-03-03', end: '2027-03-09' }], /^tasks\[1\]\.start 2027-03-03 is too early: "A" ends on 2027-03-05/);
  refused([a, { name: 'B', after: 'a', end: '2027-03-04' }], /^tasks\[1\]\.end 2027-03-04 is before the start 2027-03-06/);
  assert.deepEqual(dates(plan([a, { id: 'b', name: 'B', after: 'a', end: '2027-03-09' }])).b, ['2027-03-06', '2027-03-09']);
});

test('order in the list does not matter, a ring is named, an unknown id is refused', () => {
  const p = plan([{ id: 'c', name: 'C', after: 'b', days: 1 }, { id: 'b', name: 'B', after: 'a', days: 1 }, { id: 'a', name: 'A', start: '2027-03-01', days: 1 }]);
  assert.equal(p.tasks[0].start, '2027-03-03');
  refused([{ id: 'a', name: 'A', after: 'b', days: 1 }, { id: 'b', name: 'B', after: 'c', days: 1 }, { id: 'c', name: 'C', after: 'a', days: 1 }], /ring: "A" follows "B" follows "C" follows "A"/);
  refused([{ id: 'a', name: 'A', after: 'a', days: 1 }], /ring: "A" follows "A"/);
  for (const id of ['x', '__proto__', 'constructor']) refused([{ id: 'a', name: 'A', after: id, days: 1 }], /is the id of no task/);
});

test('wrong input is refused with the path of the value', () => {
  const ok = { name: 'A', start: '2027-03-01', days: 1 };
  for (const [task, message] of [
    [null, /^tasks\[0\] must be an object/], [{ ...ok, name: ' ' }, /^tasks\[0\]\.name/], [{ ...ok, start: '2027-02-30' }, /^tasks\[0\]\.start must be a date/], [{ ...ok, days: 0 }, /days must be a whole number/],
    [{ ...ok, days: 1.5 }, /days must be/], [{ ...ok, end: '2027-03-02' }, /not both/], [{ name: 'A', start: '2027-03-01' }, /needs either end or days/], [{ name: 'A', days: 2 }, /needs a start or after/],
    [{ name: 'A', start: '2027-03-02', end: '2027-03-01' }, /before the start/], [{ ...ok, lag: 1 }, /lag needs after/], [{ ...ok, done: 60 }, /share from 0 to 1/], [{ ...ok, finish: 'x' }, /^tasks\[0\]\.finish is not a field/],
    [{ ...ok, milestone: true }, /does not belong to a milestone/], [{ name: 'M', milestone: true }, /needs a date or after/], [{ ...ok, date: '2027-03-01' }, /belongs to a milestone/], [{ ...ok, critical: 'yes' }, /true or false/],
    [{ ...ok, baseline: { start: '2027-03-02', end: '2027-03-01' } }, /baseline\.end is before/],
  ]) refused([task], message);
  refused([{ ...ok, id: 'a' }, { ...ok, id: 'a' }], /^tasks\[1\]\.id "a" is already the id of "A"/);
  refused([{ ...ok, critical: true }], /cannot be given together with criticalPath/, { criticalPath: true });
  refused([ok], /calendar\.workdays/, { calendar: { workdays: [] } }); refused([ok], /calendar\.workdays\[0\]/, { calendar: { workdays: [0] } });
  refused([ok], /calendar\.holidays\[0\]/, { calendar: { holidays: ['Easter'] } }); refused([{ ...ok, days: 5000 }, { name: 'B', start: '2070-01-01', days: 1 }], /at most 30 years/);
  refused(Array.from({ length: 401 }, () => ok), /at most 400/); assert.throws(() => resolveSchedule({ title: 'T' }), /needs either groups or tasks/);
});

test('plain text gives the same dates as the same schedule in JSON', () => {
  const p = resolveSchedule(parseSchedule(`gantt
    title Berth 4 renewal   %% a comment
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes weekends, 2027-03-26 2027-03-29
    section Preparation
    Site set-up       :done, setup, 2027-03-01, 5d
    Dredging          :crit, dredge, after setup, 2w
    Survey: 2027-03-08, 2027-03-11
    Follow-up: 2d
    section Handover
    Handed over :milestone, m, after dredge, 0d
    Party :milestone, 2027-04-09`));
  assert.equal(p.title, 'Berth 4 renewal'); assert.deepEqual(p.groups.map((g) => g.name), ['Preparation', 'Handover']);
  // 14 working days from Mon 8 March: 8-12, 15-19, 22-25. Without inclusiveEndDates the survey ends the day before 11 March.
  assert.deepEqual(p.tasks.map((t) => [t.name, t.start, t.end]), [
    ['Site set-up', '2027-03-01', '2027-03-05'], ['Dredging', '2027-03-08', '2027-03-25'], ['Survey', '2027-03-08', '2027-03-10'],
    ['Follow-up', '2027-03-11', '2027-03-12'], ['Handed over', '2027-03-25', '2027-03-25'], ['Party', '2027-04-09', '2027-04-09'],
  ]);
  assert.equal(p.tasks[0].done, 1); assert.equal(p.tasks[1].critical, true);
  assert.equal(parseSchedule('inclusiveEndDates\nA: 2027-03-08, 2027-03-11').tasks[0].end, '2027-03-11');
  assert.deepEqual(parseSchedule('excludes weekends\nweekend friday\nA: 2027-03-08, 1d').calendar.workdays, [1, 2, 3, 4, 7]);
});

test('plain text the kit cannot draw is refused with its line', () => {
  for (const [source, message] of [
    ['gantt\nA: 2027-03-01, 5h', /^line 2: "5h": lengths are whole days/], ['A: 2027-03-01, 1.5d', /whole days/], ['dateFormat DD.MM.YYYY', /^line 1: dateFormat DD\.MM\.YYYY is not supported/], ['A: x, 2027-03-01, until b', /until is not supported/],
    ['A: 5d', /first task needs a start/], ['A: 2027-03-01, soon', /"soon" is neither/], ['A: a, b, c, 5d', /got 4 fields/], ['A: 2027-03-01,, 5d', /empty field/], ['A: 2027-03-01, 5d\nclick a href "x"', /^line 2: click is not supported/],
    ['just words', /neither a setting nor a task/], ['excludes moons', /"moons"/], ['A: 2027-03-01, 0d', /add the tag milestone/], ['A: milestone, 2027-03-01, 5d', /milestone has no length/], ['', /no task/], ['A: a b, 2027-03-01, 5d', /is not an id/],
    ['excludes monday tuesday wednesday thursday friday weekends\nA: 2027-03-01, 5d', /no working day/],
  ]) assert.throws(() => parseSchedule(source), (e) => e instanceof ScheduleError && message.test(e.message), source);
});

test('the chart escapes every text and keeps every bar inside the plot', () => {
  const evil = '"><img src=x onerror=1>';
  const html = renderSchedule({ title: evil, description: evil, groups: [{ name: evil, tasks: [{ id: evil, name: evil, start: '2027-03-01', days: 2, note: evil }, { name: 'B', after: evil, days: 3, baseline: { start: '2027-02-20', end: '2027-02-28' } }] }] }, { labels: { after: `${evil}{names}` } });
  assert.doesNotMatch(html, /<img/);
  for (const [, left, width] of renderSchedule(EXAMPLE_SCHEDULE).matchAll(/class="ks-bar[^"]*" style="left:([\d.]+)%;width:([\d.]+)%"/g)) assert.ok(+left >= 0 && +width > 0 && +left + +width <= 100.001, `${left} ${width}`);
  assert.match(renderSchedule({ title: 'T', tasks: [] }), /No tasks yet\./);
});

test('every link runs without a gap from the row it leaves to the row it enters', () => {
  const html = renderSchedule(EXAMPLE_SCHEDULE);
  const rows = html.split(/(?=<div class="ks-group">|<li class="ks-row")/).slice(1);
  const p = resolveSchedule(EXAMPLE_SCHEDULE);
  const has = (row, kind, a, b) => new RegExp(`ks-link--${kind}[^>]*data-from="${a}" data-to="${b}"`).test(row);
  let links = 0;
  for (const t of p.tasks) for (const a of t.after) {
    const from = rows.findIndex((r) => r.includes(`data-task="${a}"`)); const to = rows.findIndex((r) => r.includes(`data-task="${t.id}"`));
    assert.ok(has(rows[from], 'leave', a, t.id) && has(rows[to], 'enter', a, t.id));
    rows.forEach((r, i) => assert.equal(has(r, 'pass', a, t.id), i > Math.min(from, to) && i < Math.max(from, to), `${a} to ${t.id}, row ${i}`));
    links += 1;
  }
  assert.equal(links, 9);
  assert.doesNotMatch(renderSchedule(EXAMPLE_SCHEDULE, { links: false }), /ks-link/);
});

test('axis labels never meet at the narrowest width of their layout, from one day to thirty years', () => {
  const fmt = { day: new Intl.DateTimeFormat('de', { day: 'numeric', month: 'short', timeZone: 'UTC' }), month: new Intl.DateTimeFormat('de', { month: 'short', timeZone: 'UTC' }), monthYear: new Intl.DateTimeFormat('de', { month: 'short', year: 'numeric', timeZone: 'UTC' }) };
  const lo = dayNumber('2027-01-20');
  for (const span of [1, 2, 5, 9, 14, 30, 45, 90, 200, 365, 800, 2000, 5000, 10950]) for (const width of [236, 470, 860]) {
    const ticks = axisTicks(lo, lo + span, width, fmt);
    assert.ok(ticks.length >= 1 || span > 1, `${span} at ${width}`); assert.ok(ticks.length <= 40);
    ticks.forEach((t, i) => { const end = ((t.n - lo) / span) * width + t.label.length * 7; assert.ok(!t.label || end <= (i + 1 < ticks.length ? ((ticks[i + 1].n - lo) / span) * width : width), `${span} at ${width}: ${t.label}`); });
    if (span >= 30) assert.ok(ticks.length >= 2, `${span} at ${width}: ${ticks.length} ticks`);
  }
});

test('labels, language and options', () => {
  const de = renderSchedule(EXAMPLE_SCHEDULE, { locale: 'de-DE', labels: { critical: 'Kritisch', workdays: '{n} Arbeitstage' }, headingLevel: 2, theme: 'dark' });
  assert.match(de, /Kritisch/); assert.match(de, /12 Arbeitstage/); assert.match(de, /<h2 class="ks-title">/); assert.match(de, /<h3 class="ks-group__name">/); assert.match(de, /data-theme="dark"/); assert.match(de, /März/);
  for (const [options, message] of [[{ colour: 1 }, /options\.colour is not an option/], [{ theme: 'blue' }, /theme/], [{ headingLevel: 9 }, /headingLevel/], [{ labels: { nope: 'x' } }, /labels\.nope/], [{ labels: { done: '' } }, /labels\.done/], [{ locale: 'not a tag' }, /locale/], [{ className: '"' }, /className/], [{ links: 1 }, /links/]]) {
    assert.throws(() => renderSchedule(EXAMPLE_SCHEDULE, options), message);
  }
  assert.ok(Object.isFrozen(LABELS)); assert.throws(() => mountSchedule(null, EXAMPLE_SCHEDULE), /target must be a DOM element/);
});

test('rendering is pure: same input, same markup, input untouched', () => {
  const before = JSON.stringify(EXAMPLE_SCHEDULE);
  assert.equal(renderSchedule(EXAMPLE_SCHEDULE), renderSchedule(structuredClone(EXAMPLE_SCHEDULE))); assert.equal(JSON.stringify(EXAMPLE_SCHEDULE), before);
  assert.doesNotMatch(readFileSync(new URL('../kit/schedule/kit-schedule.css', import.meta.url), 'utf8'), /https?:|@import/);
});
