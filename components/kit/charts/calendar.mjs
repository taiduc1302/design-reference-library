/**
 * Calendar heatmap — renderCalendarChart(data, options) / mountCalendarChart(target, data, options).
 *
 * data    { categories: ['2025-01-01', …], series: [{ name, values: (number|null)[] }] } — ISO dates, one series; the
 *         order does not matter. Days between the first and the last date that are not given count as missing.
 * One column per week, one row per weekday; a year wraps into blocks where the container is narrow. Up to five colour
 * steps from pale to dark; the legend prints the limits of the scale. A missing day is an outline, never a pale colour.
 */
import { fail, pickStyle, sizeOption, seriesData, numberFormat, mountChart, r2 } from './core.mjs';
import { niceAxis, plus, tidy } from './scale.mjs';
import { box, wordsOption, ruler, fitText, label, axisLabels, plainTable, drawing } from './marks.mjs';

const FN = 'renderCalendarChart';
export const CALENDAR_LIMITS = Object.freeze({ maxSeries: 1, maxPoints: 800, maxDays: 800 });
const WORDS = Object.freeze({ missing: 'no data', average: 'average', days: 'days', low: 'Low', high: 'high' });
const DAY = 86400000;
/** One hue from pale to dark, by the number of steps in use. */
const LEVELS = Object.freeze(['#90B9E3', '#699FD8', '#4085C9', '#1A66AF', '#0B3A68']);
const levelColor = (k) => `var(--kc-level-${k + 1}, ${LEVELS[k]})`;
/** Colour steps for n levels, spread over the ramp so that the ends are always the palest and the darkest. */
const spread = (n) => (n === 1 ? [3] : Array.from({ length: n }, (_, k) => Math.round((k * 4) / (n - 1))));

/** Day number (days since 1970-01-01, UTC) of an ISO date, or null when there is no such date. */
export function dayNumber(text) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return new Date(t).toISOString().slice(0, 10) === text ? t / DAY : null;
}

/** Colour steps: at most five equal classes between multiples of a nice step, from 0 when every value is 0. level(v) → 0 … count - 1. */
export function calendarScale(lo, hi) {
  const axis = niceAxis(lo, hi, { zero: lo === 0 && hi === 0, count: 5 });
  const count = axis.ticks.length - 1;
  return { limits: axis.ticks, count, level: (v) => Math.min(count - 1, Math.max(0, Math.floor((v - axis.min) / axis.step + 1e-9))) };
}

function city(norm, o, env) {
  const s = norm.series[0];
  const title = o.title ?? s?.name ?? 'Calendar';
  const words = wordsOption(FN, o.words, WORDS);
  const weekStart = o.weekStart ?? 'monday';
  if (weekStart !== 'monday' && weekStart !== 'sunday') fail(FN, `options.weekStart must be "monday" or "sunday", got ${JSON.stringify(weekStart)}`);
  const width = ruler(FN, o, env);
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const byDay = new Map();
  norm.categories.forEach((c, i) => {
    const d = typeof c === 'string' ? dayNumber(c) : null;
    if (d === null) fail(FN, `data.categories[${i}] must be a date such as "2025-03-01", got ${JSON.stringify(c)}`);
    if (byDay.has(d)) fail(FN, `data.categories[${i}] repeats the date ${c}: give each day once`);
    byDay.set(d, norm.empty ? null : s.values[i]);
  });
  const { width: W } = sizeOption(FN, o, env, { width: 557, height: 160 }, { width: 200, height: 60 });
  if (o.height !== undefined && o.height !== null && o.height !== 'auto') fail(FN, 'options.height is not used: the calendar is as high as its weeks need at its width. Leave it out');
  if (norm.empty) return drawing({ fn: FN, chart: 'calendar', title, W, H: 120, o, env, empty: true, seed: [], body: null, desc: '' });

  const first = Math.min(...byDay.keys()); const last = Math.max(...byDay.keys());
  const n = last - first + 1;
  if (n > CALENDAR_LIMITS.maxDays) fail(FN, `data.categories runs over ${n} days; the calendar draws at most ${CALENDAR_LIMITS.maxDays}. Use one calendar per year`);
  const at = (d) => new Date(d * DAY);
  const text = (options) => { const f = new Intl.DateTimeFormat(o.locale ?? 'en', { ...options, timeZone: 'UTC' }); return (d) => f.format(at(d)); };
  const dayName = text({ weekday: 'short' }); const monthName = text({ month: 'short' }); const monthYear = text({ month: 'short', year: 'numeric' }); const full = text({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const row = (d) => (at(d).getUTCDay() + (weekStart === 'monday' ? 6 : 0)) % 7;
  const start = first - row(first); // the first day of the first column
  const weeks = Math.floor((last - start) / 7) + 1;
  const values = Array.from({ length: n }, (_, i) => byDay.get(first + i) ?? null);
  const known = values.filter((v) => v !== null);
  const scale = calendarScale(Math.min(...known), Math.max(...known));
  const colors = spread(scale.count);

  // cells between 11 and 16 px: where a year does not fit, its weeks wrap into blocks of equal length
  const left = Math.max(...[0, 2, 4].map((r) => width(dayName(start + r)))) + 6;
  const room = W - left - 1;
  const perBlock = weeks * 11 <= room ? weeks : Math.ceil(weeks / Math.ceil(weeks / Math.floor(room / 11)));
  const blocks = Math.ceil(weeks / perBlock);
  const pitch = Math.min(16, Math.floor((room / perBlock) * 100) / 100);
  const cell = pitch - 2;
  const blockHeight = 16 + 7 * pitch + 6;
  const legendY = blocks * blockHeight + 6;
  // the legend: colour steps with the limits between them, then the sign for a missing day (on its own line where it does not fit)
  const limits = axisLabels(FN, o, scale.limits);
  const widest = Math.max(...limits.map(width));
  const key0 = width(limits[0]) / 2 + 1;
  const keyStep = Math.min(Math.max(26, widest + 8), (W - key0 - widest / 2 - 1) / scale.count);
  const keyEvery = keyStep >= widest + 4 ? 1 : scale.count; // numbers too long for the steps stand at the two ends only
  const noneX = key0 + scale.count * keyStep + Math.max(12, width(limits.at(-1)) / 2 + 6);
  const lower = keyEvery > 1 && (width(limits[0]) + width(limits.at(-1))) / 2 + 8 > scale.count * keyStep ? 14 : 0; // two ends that would meet stand on two lines
  const wrap = known.length < n && noneX + 16 + width(words.missing) > W;
  const none = known.length === n ? null : wrap ? [0, legendY + 32 + lower] : [noneX, legendY];
  const H = Math.ceil(legendY + (wrap ? 48 : 32) + lower);
  const place = (d) => { const week = Math.floor((d - start) / 7); const b = Math.floor(week / perBlock); return { x: left + (week % perBlock) * pitch, y: b * blockHeight + 16 + row(d) * pitch }; };

  const points = values.map((v, i) => { const p = place(first + i); return { index: i, x: p.x + cell / 2, y: p.y + cell / 2, w: cell, h: cell, title: full(first + i), rows: [{ name: s.name, value: v === null ? words.missing : fmt(v), color: v === null ? 'transparent' : levelColor(colors[scale.level(v)]) }] }; });
  const grow = (k) => 0.3 + 0.7 * ((k + 1) / scale.count); // forced colours and options.patterns: a square that grows with the step
  const cellMark = (x, y, size, v) => {
    if (v === null) return `<path class='kcx__none' d='${box(x + 0.5, y + 0.5, size - 1, size - 1)}'/>`;
    const k = scale.level(v);
    const side = size * grow(k);
    return `<g style='--kc-mark:${levelColor(colors[k])}'><path class='kcm kcm-cell' d='${box(x, y, size, size)}'/><path class='kcm-size' d='${box(x + (size - side) / 2, y + (size - side) / 2, side, side)}'/></g>`;
  };
  const body = () => {
    let out = '';
    for (let b = 0; b < blocks; b++) {
      for (const r of [0, 2, 4]) out += label(left - 6, b * blockHeight + 16 + r * pitch + cell / 2, dayName(start + r), { anchor: 'end' });
      let free = 0;
      for (let w = b * perBlock; w < Math.min(weeks, (b + 1) * perBlock); w++) {
        // a month is named over the week that holds its first day (and the first week of a block, if there is room before the next name)
        const days = Array.from({ length: 7 }, (_, k) => start + w * 7 + k).filter((d) => d >= first && d <= last);
        const turn = days.find((d) => at(d).getUTCDate() === 1);
        const d = turn ?? (w === b * perBlock ? days[0] : undefined);
        if (d === undefined) continue;
        const x = left + (w % perBlock) * pitch;
        const name = at(d).getUTCMonth() === 0 || d === first ? monthYear(d) : monthName(d);
        const next = turn === undefined ? Array.from({ length: 5 }, (_, k) => w + k).find((q) => Array.from({ length: 7 }, (_, j) => start + q * 7 + j).some((e) => at(e).getUTCDate() === 1)) : undefined;
        if (x < free || (next !== undefined && next < (b + 1) * perBlock && (next - w) * pitch < width(name) + 6) || x + width(name) > W) continue;
        out += label(x, b * blockHeight + 7, name, { cls: 'kcx__cat' });
        free = x + width(name) + 6;
      }
    }
    values.forEach((v, i) => { const p = place(first + i); out += cellMark(p.x, p.y, cell, v); });
    for (let k = 0; k < scale.count; k++) { const side = 10 * grow(k); out += `<g style='--kc-mark:${levelColor(colors[k])}'><path class='kcm kcm-cell' d='${box(key0 + k * keyStep, legendY, keyStep - 1, 10)}'/><path class='kcm-size' d='${box(key0 + (k + 0.5) * keyStep - (side + 1) / 2, legendY + 5 - side / 2, side, side)}'/></g>`; }
    limits.forEach((l, k) => { if (k % keyEvery === 0) out += label(key0 + k * keyStep - 0.5, legendY + 20 + (k ? lower : 0), l, { anchor: 'middle' }); });
    if (none) out += `<path class='kcx__none' d='${box(none[0] + 0.5, none[1] + 0.5, 9, 9)}'/>` + label(none[0] + 15, none[1] + 5, fitText(words.missing, W - none[0] - 16, width));
    return out;
  };

  // text alternative: range, missing days, extremes and the average of each month (a list of 365 values helps nobody)
  const pick = (better) => first + values.reduce((a, v, i) => (v !== null && (a < 0 || better(v, values[a])) ? i : a), -1);
  const lo = pick((a, b) => a < b); const hi = pick((a, b) => a > b);
  const months = new Map();
  values.forEach((v, i) => { const m = monthYear(first + i); if (!months.has(m)) months.set(m, []); if (v !== null) months.get(m).push(v); });
  const missing = n - known.length;
  const desc = n === 1 ? `${full(first)}: ${fmt(values[0])}.` : `${full(first)} – ${full(last)}: ${n} ${words.days}${missing ? `, ${missing} ${words.missing}` : ''}. ${words.low} ${fmt(values[lo - first])} (${full(lo)}), ${words.high} ${fmt(values[hi - first])} (${full(hi)}). ` +
    `${[...months].map(([m, list]) => `${m}: ${list.length ? `${words.average} ${fmt(tidy(list.reduce(plus, 0) / list.length))}` : words.missing}`).join('; ')}.`;
  return drawing({ fn: FN, chart: 'calendar', title, W, H, o, env, points, body, desc, seed: [first, values],
    extra: { keys: { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }, hitRadius: 2 },
    table: o.table ? plainTable(title, ['', s.name], values.map((v, i) => [full(first + i), v === null ? '' : fmt(v)])) : '' });
}

/** One drawing, two looks: "plain" takes its colours, type and text sizes from plain-css.mjs. */
export const CALENDAR_STYLES = { city, plain: city };
function build(data, options, env = {}) {
  const o = options ?? {};
  const style = pickStyle(FN, o, CALENDAR_STYLES, 'city');
  if (Array.isArray(data?.series) && data.series.length > 1) fail(FN, `data.series has ${data.series.length} series; a calendar shows one. Use one calendar per series`);
  return CALENDAR_STYLES[style](seriesData(FN, data, CALENDAR_LIMITS), o, env);
}
/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderCalendarChart = (data, options) => build(data, options).html;
export const mountCalendarChart = (target, data, options) => mountChart('mountCalendarChart', build, target, data, options);

const march = Array.from({ length: 31 }, (_, i) => `2025-03-${String(i + 1).padStart(2, '0')}`);
export const EXAMPLE_CALENDAR = Object.freeze({
  data: { categories: march, series: [{ name: 'Trips, thousand', values: [8.1, 7.4, 6.2, 6.0, 6.3, 6.5, 7.2, 8.4, 7.9, 6.1, 6.2, 6.4, 6.6, 7.3, 8.8, 8.0, 6.3, null, null, 6.7, 7.5, 9.1, 8.3, 6.5, 6.6, 6.8, 7.0, 7.7, 9.4, 8.6, 6.8] }] },
  options: { style: 'city', title: 'Trips per day in March 2025, thousand' },
});
