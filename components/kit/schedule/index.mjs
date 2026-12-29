/**
 * Schedule kit: a Gantt chart of whole days from JSON or from plain text (Mermaid's gantt syntax).
 *   renderSchedule(input, options) → HTML string, no DOM needed
 *   mountSchedule(target, input, options) → { update, destroy, schedule }: names become buttons that mark what a task
 *     waits for and what waits for it
 * The dates come from plan.mjs (calendar, links, float, critical path), the text format from text.mjs. Original code.
 */
import { resolveSchedule, dayNumber, isoDate, weekday, ScheduleError } from './plan.mjs';
import { parseSchedule } from './text.mjs';

export { resolveSchedule, ScheduleError, LIMITS } from './plan.mjs';
export { parseSchedule } from './text.mjs';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
/** A text in its own direction: on a page from right to left "1 – 5 Mar" stays in this order. */
const own = (s) => `<bdi>${esc(s)}</bdi>`;
const pct = (v) => `${Math.round(v * 1e5) / 1e3}%`;

/** Words of the chart. Replace any of them with options.labels; {n}, {names} and {date} are filled in. */
export const LABELS = Object.freeze({
  workday: '{n} working day', workdays: '{n} working days', day: '{n} day', days: '{n} days', done: '{n}% done', critical: 'Critical', task: 'Task', planned: 'Remaining',
  finished: 'Done', milestone: 'Milestone', baseline: 'Baseline', today: 'Today', after: 'after {names}', wait: 'after {names}, plus {n}', float: 'float {n}', baselineDates: 'baseline {dates}', empty: 'No tasks yet.',
});

/* The axis is laid out for the narrowest plot of each layout, so labels cannot meet at any width above it. */
const AXES = [['narrow', 236], ['mid', 470], ['wide', 860]];
const CHAR = 7.4;
const EAST = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu; // a letter of East Asia is as wide as the text is high: 12 px
const BROAD = /[\p{Script=Tamil}\p{Script=Malayalam}]/gu; // up to 13.3 px a sign
const wide = (label) => label.length * CHAR + (label.match(EAST)?.length ?? 0) * (12 - CHAR) + (label.match(BROAD)?.length ?? 0) * (14 - CHAR);
const MONTHS = [1, 2, 3, 6];

function ticksOf(lo, hi, kind, step, fmt) {
  const out = [];
  if (kind === 'day') {
    // Weeks start on Monday; day 4 after 1970-01-01 was one.
    const first = step % 7 === 0 ? lo + ((4 - lo) % 7 + 7) % 7 : lo;
    for (let n = first; n < hi; n += step) out.push({ n, label: fmt.day.format(n * 864e5) });
    return out;
  }
  const d = new Date(lo * 864e5);
  let y = d.getUTCFullYear(); let m = d.getUTCMonth();
  for (;;) {
    const n = Date.UTC(y, m, 1) / 864e5;
    if (n >= hi) break;
    if (n >= lo && m % step === 0 && (kind === 'month' || y % (step / 12) === 0)) {
      const label = kind === 'year' ? String(y) : fmt.month.format(n * 864e5);
      out.push(kind === 'month' && (!out.length || m === 0) ? { n, label, long: fmt.monthYear.format(n * 864e5) } : { n, label });
    }
    m += 1; if (m === 12) { m = 0; y += 1; }
  }
  return out;
}

/** The finest step whose labels all fit at `width` pixels. */
export function axisTicks(lo, hi, width, fmt) {
  const steps = [['day', 1], ...(hi - lo < 9 ? [['day', 2]] : []), ['day', 7], ['day', 14], ...MONTHS.map((s) => ['month', s]), ['year', 12], ['year', 24], ['year', 60], ['year', 120]];
  const at = (n) => ((n - lo) / (hi - lo)) * width;
  for (const [kind, step] of steps) {
    const ticks = ticksOf(lo, hi, kind, step, fmt);
    if (!ticks.length) continue;
    const room = (i, label) => i === ticks.length - 1 || at(ticks[i + 1].n) - at(ticks[i].n) >= wide(label) + 10;
    if (!ticks.every((t, i) => room(i, t.label))) continue;
    // The year stands with January and with the first month where there is room; the chart's heading always names it.
    ticks.forEach((t, i) => { if (t.long && room(i, t.long) && (i < ticks.length - 1 || width - at(t.n) >= wide(t.long) + 5)) t.label = t.long; });
    // The last label may stand too close to the edge: its line stays, the text goes.
    const last = ticks[ticks.length - 1];
    if (width - at(last.n) < wide(last.label) + 5) last.label = '';
    if (ticks.some((t) => t.label)) return ticks;
  }
  return [{ n: lo, label: fmt.day.format(lo * 864e5) }];
}

function readOptions(options) {
  const o = options ?? {};
  if (typeof o !== 'object' || Array.isArray(o)) throw new ScheduleError('options must be an object');
  const allowed = ['locale', 'theme', 'headingLevel', 'labels', 'links', 'className'];
  for (const k of Object.keys(o)) if (!allowed.includes(k)) throw new ScheduleError(`options.${k} is not an option; use ${allowed.join(', ')}`);
  const theme = o.theme ?? 'light';
  if (!['light', 'dark', 'auto'].includes(theme)) throw new ScheduleError('options.theme must be "light", "dark" or "auto"');
  const level = o.headingLevel ?? 3;
  if (!Number.isInteger(level) || level < 2 || level > 5) throw new ScheduleError('options.headingLevel must be a whole number from 2 to 5');
  if (o.links !== undefined && typeof o.links !== 'boolean') throw new ScheduleError('options.links must be true or false');
  const className = o.className ?? '';
  if (typeof className !== 'string' || !/^[\w -]*$/.test(className)) throw new ScheduleError('options.className must be class names separated by spaces');
  const labels = { ...LABELS };
  for (const [k, v] of Object.entries(o.labels ?? {})) {
    if (!Object.hasOwn(LABELS, k)) throw new ScheduleError(`options.labels.${k} is not a label; use ${Object.keys(LABELS).join(', ')}`);
    if (typeof v !== 'string' || !v) throw new ScheduleError(`options.labels.${k} must be a text`);
    labels[k] = v;
  }
  const locale = o.locale ?? 'en-GB';
  let fmt;
  try {
    const make = (parts) => new Intl.DateTimeFormat(locale, { ...parts, timeZone: 'UTC' });
    fmt = { day: make({ day: 'numeric', month: 'short' }), month: make({ month: 'short' }), monthYear: make({ month: 'short', year: 'numeric' }), full: make({ day: 'numeric', month: 'short', year: 'numeric' }), number: new Intl.NumberFormat(locale) };
  } catch { throw new ScheduleError(`options.locale ${JSON.stringify(locale)} is not a language tag like "en-GB"`); }
  return { theme, level, labels, fmt, links: o.links ?? true, className: className.trim() };
}

const fill = (label, values) => label.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);

function draw(input, options, interactive) {
  const plan = resolveSchedule(input);
  const o = readOptions(options);
  const { labels, fmt } = o;
  const num = (iso) => dayNumber(iso);
  const day = (iso) => fmt.full.format(num(iso) * 864e5);
  const range = (a, b) => (a === b ? day(a) : typeof fmt.full.formatRange === 'function' ? fmt.full.formatRange(num(a) * 864e5, num(b) * 864e5) : `${day(a)} – ${day(b)}`);
  const daysText = (n) => fill(labels[(plan.calendar ? 'workday' : 'day') + (n === 1 ? '' : 's')], { n: fmt.number.format(n) });
  const H = `h${o.level}`; const G = `h${o.level + 1}`;
  const root = (body) => `<section class="ks${o.className ? ` ${o.className}` : ''}" data-theme="${o.theme}">${body}</section>`;
  const now = plan.today === null ? null : num(plan.today) + 0.5;
  const edges = plan.tasks.flatMap((t) => [num(t.start), num(t.end) + 1, ...(t.baseline ? [num(t.baseline.start), num(t.baseline.end) + 1] : [])]);
  const lo = Math.min(...edges); const hi = Math.max(...edges);
  const inside = now !== null && now >= lo && now <= hi;
  // Today in words: for screen readers where the line shows it, for everybody where it lies outside the chart.
  const nowWords = now === null ? '' : ` <span class="ks-now${inside ? ' ks-now--drawn' : ''}">${own(`${labels.today}, ${day(plan.today)}`)}</span>`;
  const head = `<header class="ks-head"><${H} class="ks-title">${own(plan.title)}</${H}>${plan.tasks.length ? `<p class="ks-range">${own(range(plan.start, plan.finish))}${nowWords}</p>` : ''}${plan.description ? `<p class="ks-desc">${own(plan.description)}</p>` : ''}</header>`;
  if (!plan.tasks.length) return { html: root(`${head}<p class="ks-empty">${esc(labels.empty)}</p>`), plan };

  const x = (n) => (n - lo) / (hi - lo);

  // Bars and their row numbers; headings are rows too, so a link can pass through them.
  const rows = [];
  for (const g of plan.groups) { if (g.name !== null) rows.push({ heading: g.name }); for (const t of g.tasks) rows.push({ task: t }); }
  const place = new Map();
  rows.forEach((r, i) => {
    if (!r.task) return;
    const t = r.task;
    // A milestone stands in the middle of its day, as the reader looks for it under the date.
    place.set(t.id, { row: i, from: t.milestone ? x(num(t.end) + 0.5) : x(num(t.start)), to: x(num(t.end) + 1), milestone: t.milestone });
  });
  const lines = rows.map(() => []);
  if (o.links) {
    for (const t of plan.tasks) {
      const b = place.get(t.id);
      for (const id of t.after) {
        const a = place.get(id);
        const down = b.row > a.row;
        const from = a.milestone ? a.from : a.to;
        const pair = `data-from="${esc(id)}" data-to="${esc(t.id)}"`;
        const crit = plan.criticalPath && t.critical && plan.tasks.find((p) => p.id === id).critical ? ' ks-link--critical' : '';
        const inset = b.milestone ? '0px' : 'var(--ks-inset)';
        const at = `left:calc(${pct(b.from)} + ${inset})`;
        // Out of the bar's end along its middle, then straight down or up onto the start of the next bar.
        if (b.from >= from) lines[a.row].push(`<i class="ks-link ks-link--out${crit}" ${pair} style="left:${pct(from)};width:calc(${pct(b.from - from)} + ${inset})"></i>`);
        lines[a.row].push(`<i class="ks-link ks-link--leave ${down ? 'ks-down' : 'ks-up'}${crit}" ${pair} style="${at}"></i>`);
        for (let r = Math.min(a.row, b.row) + 1; r < Math.max(a.row, b.row); r += 1) lines[r].push(`<i class="ks-link ks-link--pass${crit}" ${pair} style="${at}"></i>`);
        lines[b.row].push(`<i class="ks-link ks-link--enter ${down ? 'ks-down' : 'ks-up'}${b.milestone ? ' ks-to-milestone' : ''}${crit}" ${pair} style="${at}"></i>`);
      }
    }
  }

  const part = (words, cls) => `<span${cls ? ` class="${cls}"` : ''}>${own(words)}</span>`;
  const detail = (t) => {
    const parts = [part(range(t.start, t.end), 'ks-dates')];
    if (!t.milestone) parts.push(part(daysText(t.days)));
    if (t.done !== null) { // as in the progress ring: work that is not finished is never "100 %", work that has begun never "0 %"
      const n = Math.round(Number((t.done * 100).toPrecision(15)));
      parts.push(part(fill(labels.done, { n: n === 100 && t.done < 1 ? `>${fmt.number.format(99)}` : n === 0 && t.done > 0 ? `<${fmt.number.format(1)}` : fmt.number.format(n) })));
    }
    if (t.critical) parts.push(part(labels.critical, 'ks-tag'));
    else if (plan.criticalPath) parts.push(part(fill(labels.float, { n: daysText(t.float) })));
    if (t.baseline) parts.push(part(fill(labels.baselineDates, { dates: range(t.baseline.start, t.baseline.end) })));
    if (t.afterNames.length) parts.push(part(fill(t.lag ? labels.wait : labels.after, { names: t.afterNames.join(', '), n: daysText(t.lag) }), 'ks-after'));
    if (t.note) parts.push(part(t.note, 'ks-note'));
    return parts.join(' ');
  };
  const bar = (t) => {
    const base = t.baseline ? `<i class="ks-base" style="left:${pct(x(num(t.baseline.start)))};width:${pct(x(num(t.baseline.end) + 1) - x(num(t.baseline.start)))}"></i>` : '';
    const cls = `${t.critical ? ' ks-critical' : ''}${t.done === 1 ? ' ks-done' : ''}`;
    if (t.milestone) return `${base}<i class="ks-diamond${cls}" style="left:${pct(place.get(t.id).from)}"></i>`;
    return `${base}<i class="ks-bar${cls}" style="left:${pct(x(num(t.start)))};width:${pct(x(num(t.end) + 1) - x(num(t.start)))}">${t.done ? `<i class="ks-fill" style="width:${pct(t.done)}"></i>` : ''}</i>`;
  };
  const row = (t, i) => `<li class="ks-row" data-task="${esc(t.id)}"><div class="ks-name">${interactive ? `<button type="button" class="ks-label" aria-pressed="false">${own(t.name)}</button>` : `<span class="ks-label">${own(t.name)}</span>`}<span class="ks-detail">${detail(t)}</span></div><div class="ks-track" aria-hidden="true">${lines[i].join('')}${bar(t)}</div></li>`;

  let i = 0;
  const body = plan.groups.map((g) => {
    const heading = g.name === null ? '' : `<div class="ks-group"><${G} class="ks-group__name">${own(g.name)}</${G}><div class="ks-track" aria-hidden="true">${lines[i++].join('')}</div></div>`;
    return `${heading}${g.tasks.length ? `<ol class="ks-tasks" role="list">${g.tasks.map((t) => row(t, i++)).join('')}</ol>` : ''}`;
  }).join('');

  const axes = AXES.map(([name, width]) => [name, axisTicks(lo, hi, width, fmt)]);
  // With larger letters a label takes two lines, and one is seen: the one with the day, or with the month of "2027年5月". Many languages put it at the end.
  const cutAt = (t) => { const [f, last, first] = t.long === t.label ? [fmt.monthYear, 'month', 'year'] : t.label === fmt.day.format(t.n * 864e5) ? [fmt.day, 'day', 'month'] : []; const parts = f?.formatToParts(t.n * 864e5) ?? []; const i = parts.findIndex((p) => p.type === last); return parts.findIndex((p) => p.type === first) < i ? parts.slice(0, i).map((p) => p.value).join('').length : 0; };
  const ends = (t) => cutAt(t) > 0;
  const words = (t) => { const i = cutAt(t); return i ? `${esc(t.label.slice(0, i))}${/\s$/.test(t.label.slice(0, i)) ? '' : '<wbr>'}${esc(t.label.slice(i))}` : esc(t.label); };
  const axis = axes.map(([name, ticks]) => `<div class="ks-axis ks-at-${name}">${ticks.map((t, k) => (t.label ? `<span${ends(t) ? ' class="ks-ends"' : ''} style="left:${pct(x(t.n))};max-width:${pct((k + 1 < ticks.length ? x(ticks[k + 1].n) : 1) - x(t.n))}">${words(t)}</span>` : '')).join('')}</div>`).join('');
  const grid = axes.map(([name, ticks]) => `<div class="ks-grid ks-at-${name}">${ticks.map((t) => `<i style="left:${pct(x(t.n))}"></i>`).join('')}</div>`).join('');
  // Days off are shaded while one of them is still wide enough to see (about 3 px on the wide layout).
  const off = []; const works = (n) => plan.calendar.workdays.includes(weekday(n)) && !plan.calendar.holidays.includes(isoDate(n));
  if (plan.calendar && hi - lo <= 280) for (let n = lo; n < hi; n += 1) if (!works(n)) { const last = off[off.length - 1]; if (last && last[1] === n) last[1] = n + 1; else off.push([n, n + 1]); }
  const shade = off.map(([a, b]) => `<i class="ks-off" style="left:${pct(x(a))};width:${pct(x(b) - x(a))}"></i>`).join('');
  const today = inside ? `<i class="ks-today" style="left:${pct(x(now))}"></i>` : '';
  const todayLabel = inside ? `<div class="ks-axis ks-axis--today"><span style="left:${pct(x(now))};transform:translateX(-${pct(x(now))})">${esc(labels.today)}, ${esc(fmt.day.format(num(plan.today) * 864e5))}</span></div>` : '';

  const some = (f) => plan.tasks.some(f);
  const keys = [];
  const bars = plan.tasks.filter((t) => !t.milestone);
  if (bars.some((t) => t.done)) keys.push(['ks-key--done', labels.finished]);
  if (bars.some((t) => t.done !== 1)) keys.push(['ks-key--plan', labels.planned]);
  if (some((t) => t.critical)) keys.push(['ks-key--critical', labels.critical]);
  if (some((t) => t.milestone)) keys.push(['ks-key--milestone', labels.milestone]);
  if (some((t) => t.baseline)) keys.push(['ks-key--baseline', labels.baseline]);
  const legend = keys.length > 1 ? `<ul class="ks-legend" role="list">${keys.map(([c, l]) => `<li><i class="ks-key ${c}" aria-hidden="true"></i>${esc(l)}</li>`).join('')}</ul>` : '';

  const html = root(`${head}${legend}<div class="ks-chart"><div class="ks-scale" aria-hidden="true">${todayLabel}${axis}</div><div class="ks-body"><div class="ks-back" aria-hidden="true">${shade}${grid}${today}</div>${body}</div></div>`);
  return { html, plan };
}

/** Schedule → HTML string. `input` is described in README.md; a text goes through parseSchedule first. */
export function renderSchedule(input, options) {
  return draw(typeof input === 'string' ? parseSchedule(input) : input, options, false).html;
}

/** Draws into `target` (replacing its children). A press on a task's name marks its links; Escape or a second press clears them. */
export function mountSchedule(target, input, options) {
  if (!target || typeof target.replaceChildren !== 'function' || typeof target.addEventListener !== 'function') throw new TypeError('target must be a DOM element');
  let plan; let picked = null;
  const mark = (id) => {
    picked = id;
    const task = plan.tasks.find((t) => t.id === id);
    const chain = new Set(task ? [id, ...task.after, ...plan.tasks.filter((t) => t.after.includes(id)).map((t) => t.id)] : []);
    target.querySelector('.ks')?.toggleAttribute('data-picked', chain.size > 0);
    for (const row of target.querySelectorAll('.ks-row')) {
      row.toggleAttribute('data-near', chain.has(row.dataset.task));
      row.querySelector('.ks-label').setAttribute('aria-pressed', String(row.dataset.task === id));
    }
    for (const link of target.querySelectorAll('.ks-link')) link.toggleAttribute('data-near', id !== null && (link.dataset.from === id || link.dataset.to === id));
  };
  const show = (next, opts) => {
    const drawn = draw(typeof next === 'string' ? parseSchedule(next) : next, opts, true);
    const row = target.ownerDocument.activeElement?.closest?.('.ks-row'); const focused = row && target.contains(row) ? row.dataset.task : null;
    plan = drawn.plan; target.innerHTML = drawn.html;
    mark(plan.tasks.some((t) => t.id === picked) ? picked : null);
    if (focused !== null) [...target.querySelectorAll('.ks-row')].find((r) => r.dataset.task === focused)?.querySelector('.ks-label').focus({ preventScroll: true });
  };
  const onClick = (event) => {
    const button = event.target.closest?.('.ks-label');
    if (!button || !target.contains(button)) return;
    const id = button.closest('.ks-row').dataset.task;
    mark(id === picked ? null : id);
  };
  const onKey = (event) => { if (event.key === 'Escape' && picked !== null) { event.stopPropagation(); mark(null); } };
  let last = options;
  show(input, last);
  target.addEventListener('click', onClick);
  target.addEventListener('keydown', onKey);
  return {
    update(next, opts = last) { show(next, opts); last = opts; },
    destroy() { target.removeEventListener('click', onClick); target.removeEventListener('keydown', onKey); target.replaceChildren(); },
    get schedule() { return plan; },
  };
}

/** Fictional example. */
export const EXAMPLE_SCHEDULE = Object.freeze({
  title: 'North Quay berth renewal',
  description: 'Harbourline Ferry Network (fictional). Monday to Friday, two holidays.',
  calendar: { workdays: [1, 2, 3, 4, 5], holidays: ['2027-03-26', '2027-03-29'] },
  today: '2027-03-17',
  criticalPath: true,
  groups: [
    { name: 'Preparation', tasks: [
      { id: 'setup', name: 'Site set-up', start: '2027-03-01', days: 5, done: 1 },
      { id: 'survey', name: 'Seabed survey', after: 'setup', days: 4, done: 1 },
      { id: 'steel', name: 'Steel fabrication', start: '2027-03-01', days: 24, done: 0.55, baseline: { start: '2027-03-01', end: '2027-03-29' } },
    ] },
    { name: 'Marine works', tasks: [
      { id: 'dredge', name: 'Dredging', after: 'survey', days: 8, done: 0.4, baseline: { start: '2027-03-11', end: '2027-03-19' } },
      { id: 'piles', name: 'Piling, 24 piles', after: 'dredge', days: 12 },
      { id: 'cap', name: 'Concrete cap', after: 'piles', days: 7 },
      { id: 'cure', name: 'Load test', after: 'cap', lag: 5, days: 2, note: 'five working days of curing first' },
    ] },
    { name: 'Handover', tasks: [
      { id: 'ramp', name: 'Install boarding ramp', after: ['steel', 'cap'], days: 6 },
      { id: 'open', name: 'Berth back in service', after: ['cure', 'ramp'], milestone: true },
    ] },
  ],
});
