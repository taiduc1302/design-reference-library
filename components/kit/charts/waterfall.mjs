/**
 * Waterfall chart — renderWaterfallChart(data, options) / mountWaterfallChart(target, data, options).
 *
 * data    { steps: [{ name, value, type?: 'total' }] } — a step adds its value to the running total; a step of type
 *         'total' shows the running total itself. Its value may be left out; when it is given it must be the running total.
 * options orientation 'vertical', 'horizontal' or 'auto' (default: columns while every name and number fits its column),
 *         lowerIsBetter (an increase takes the colour of a bad change), tolerance, legend, words
 */
import { fail, pickStyle, sizeOption, numberFormat, numberOrNull, mountChart, oneOf, r2 } from './core.mjs';
import { niceAxis, plus } from './scale.mjs';
import { colorOf, markStyle, mark, box, textures, flag, needHeight, wordsOption, ruler, fitText, label, axisLabels, legend, swatch, grid, spacedAxis, overhang, bandLabels, plainTable, drawing } from './marks.mjs';

const FN = 'renderWaterfallChart';
export const WATERFALL_LIMITS = Object.freeze({ maxSteps: 30 });
const WORDS = Object.freeze({ increase: 'Increase', decrease: 'Decrease', total: 'Total', change: 'Change', running: 'Running total' });
const GOOD = { role: 'positive', color: '#0066CC', ink: '#FFFFFF' };
const BAD = { role: 'negative', color: '#C75B5B', ink: '#000000' };
const TOTAL = { role: 'total', color: '#4A5D66', ink: '#FFFFFF', texture: 0 };

/** Validated steps with the running total before and after each: { name, kind, from, to, value }. */
export function waterfallSteps(fn, data, tolerance) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.steps)) fail(fn, 'data must be an object like { steps: [{ name, value }, { name, type: "total" }] }');
  if (data.steps.length > WATERFALL_LIMITS.maxSteps) fail(fn, `data.steps has ${data.steps.length} steps; the chart draws at most ${WATERFALL_LIMITS.maxSteps}. Fold the smallest into "Other"`);
  let run = 0; let size = 0; let noise = 0; // the running total is exact, but for values that are themselves the result of a calculation
  return data.steps.map((step, i) => {
    const path = `data.steps[${i}]`;
    if (!step || typeof step !== 'object') fail(fn, `${path} must be an object { name, value, type? }`);
    if (typeof step.name !== 'string' || !step.name.trim()) fail(fn, `${path}.name must be a non-empty string, got ${JSON.stringify(step.name)}`);
    if (step.type !== undefined && step.type !== 'total' && step.type !== 'change') fail(fn, `${path}.type must be "total" or "change" (the default), got ${JSON.stringify(step.type)}`);
    const value = numberOrNull(fn, step.value, `${path}.value ("${step.name}")`);
    const from = run;
    if (value !== null && !Number.isSafeInteger(value) && Number(value.toPrecision(15)) !== value) noise = 1e-13;
    if (step.type === 'total') {
      // the first total is where the bridge starts; every later one has to be what the steps add up to
      if (i === 0 && value === null) fail(fn, `${path} ("${step.name}") is a total without a value before any step: give its value`);
      const gap = i > 0 && value !== null ? plus(value, -run) : 0;
      if (Math.abs(gap) > tolerance + size * noise) fail(fn, `${path} ("${step.name}") says ${value}, but the steps before it add up to ${run}. Correct the steps, add one for the difference of ${gap}, or set options.tolerance if it comes from rounding`);
      run = value ?? run;
      size = Math.max(size, Math.abs(run));
      return { name: step.name, kind: 'total', from: 0, to: run, value: run };
    }
    if (value === null) fail(fn, `${path} ("${step.name}") has no value: without it the running total after it is not known. Leave the step out or give 0`);
    run = plus(run, value);
    size = Math.max(size, Math.abs(value), Math.abs(run));
    return { name: step.name, kind: value < 0 ? 'decrease' : 'increase', from, to: run, value };
  });
}

function city(data, o, env) {
  const tolerance = o.tolerance ?? 0;
  if (typeof tolerance !== 'number' || !Number.isFinite(tolerance) || tolerance < 0) fail(FN, `options.tolerance must be a number of 0 or more, got ${JSON.stringify(o.tolerance)}`);
  const steps = waterfallSteps(FN, data, tolerance);
  const title = o.title ?? 'Waterfall chart';
  const words = wordsOption(FN, o.words, WORDS);
  const wanted = oneOf(FN, 'orientation', o.orientation, ['auto', 'vertical', 'horizontal'], 'auto');
  const lower = flag(FN, 'lowerIsBetter', o.lowerIsBetter, false);
  const slot = { increase: { ...(lower ? BAD : GOOD), texture: 'hollow' }, decrease: { ...(lower ? GOOD : BAD), texture: 1 }, total: TOTAL };
  const width = ruler(FN, o, env);
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const signed = (v) => { const s = fmt(v); return v > 0 && !s.startsWith('+') ? `+${s}` : s; };
  const n = steps.length;
  const texts = steps.map((q) => (q.kind === 'total' ? fmt(q.value) : signed(q.value)));
  const textWidth = Math.max(0, ...texts.map(width));
  const names = steps.map((q) => q.name);

  const ends = steps.flatMap((q) => [q.from, q.to]);
  const axisOf = (count) => niceAxis(Math.min(...ends), Math.max(...ends), { count }); const print = (ticks) => axisLabels(FN, o, ticks);
  const probe = sizeOption(FN, o, env, { width: 557, height: 240 }, { width: 200, height: 120 }).width;
  const column = n ? (probe - Math.max(44, Math.max(...print(axisOf(5).ticks).map(width)) + 10)) / n : 44; // the width that a column would have
  const vertical = wanted === 'vertical' || (wanted === 'auto' && bandLabels(names, column, width).fits && textWidth <= column - 4);
  const kinds = ['increase', 'decrease', 'total'].filter((k) => steps.some((q) => q.kind === k));
  const items = (id) => (flag(FN, 'legend', o.legend, true) ? kinds.map((k) => ({ name: words[k], key: swatch(id, slot[k]) })) : []);
  const legendHeight = legend(items(''), { width: probe, text: width }).height;
  const { width: W, height: H } = sizeOption(FN, o, env, { width: 557, height: vertical ? 220 + legendHeight : legendHeight + n * 26 + 24 }, { width: 200, height: 120 });
  const empty = !n;
  if (!empty) needHeight(FN, H, legendHeight + (vertical ? 90 : 28 + n * 10), vertical ? 'the legend and the columns' : `the legend and ${n} bars`);
  const nameWidth = vertical ? 0 : Math.min(Math.max(0, ...names.map(width)) + 8, W * 0.38);
  const below = !empty && steps.some((q) => Math.max(q.from, q.to) <= 0 && q.value !== 0);
  const beside = !vertical && W - nameWidth - (below ? textWidth + 6 : 0) - textWidth - 8 >= W * 0.3; // numbers that would leave the bars no room are left to the tooltip and the table
  const plot = (list) => { const over = overhang(list, width); return vertical ? [Math.max(0, ...list.map(width)) + 8, W - 2] : [Math.max(nameWidth + (below && beside ? textWidth + 6 : 0), over[0]), W - Math.max(beside ? textWidth + 8 : 0, over[1])]; };
  const y0 = legendHeight + (vertical ? 16 : 6);
  const y1 = H - 22 - (vertical && below ? 12 : 0);
  const upright = Math.max(2, Math.min(5, Math.floor((y1 - y0) / 16)));
  const { axis, ticks } = empty ? { axis: null, ticks: [] } : vertical ? { axis: axisOf(upright), ticks: print(axisOf(upright).ticks) } : spacedAxis(Math.max(2, Math.min(5, Math.floor(W / 90))), axisOf, print, plot, width);
  const [x0, x1] = plot(ticks);
  const at = (v) => { const t = (v - axis.min) / (axis.max - axis.min); return vertical ? y1 - t * (y1 - y0) : x0 + t * (x1 - x0); };
  const band = (vertical ? x1 - x0 : y1 - y0) / Math.max(1, n);
  const thick = Math.min(band * 0.6, vertical ? 48 : 18);
  const cut = bandLabels(names, band, width);
  const mid = (k) => (vertical ? x0 : y0) + band * (k + 0.5);

  const points = [];
  if (!empty) steps.forEach((q, k) => {
    const a = at(q.from); const b = at(q.to); const c = slot[q.kind];
    points.push({ index: k, x: vertical ? mid(k) : (a + b) / 2, y: vertical ? (a + b) / 2 : mid(k), w: vertical ? thick : Math.abs(a - b), h: vertical ? Math.abs(a - b) : thick, title: q.name,
      rows: q.kind === 'total' ? [{ name: words.total, value: fmt(q.value), color: colorOf(c) }] : [{ name: words.change, value: signed(q.value), color: colorOf(c) }, { name: words.running, value: fmt(q.to), color: 'transparent' }] });
  });
  const body = (id) => {
    let s = textures(id, kinds.map((k) => slot[k].texture)) + legend(items(id), { width: W, text: width }).svg;
    s += grid(axis, ticks, vertical ? { at, vertical, from: x0, to: x1, labelAt: x0 - 6 } : { at, vertical, from: y0, to: y1, labelAt: H - 10 });
    steps.forEach((q, k) => {
      const m = mid(k); const c = slot[q.kind];
      const lo = Math.min(at(q.from), at(q.to)); const len = Math.max(Math.abs(at(q.from) - at(q.to)), 1);
      // the level that the next step starts from
      if (k < n - 1) s += `<path class='kcx__link' d='${vertical ? `M${r2(m + thick / 2)} ${r2(at(q.to))}H${r2(mid(k + 1) - thick / 2)}` : `M${r2(at(q.to))} ${r2(m + thick / 2)}V${r2(mid(k + 1) - thick / 2)}`}'/>`;
      s += `<g${markStyle(c)}>${mark(id, c, vertical ? box(m - thick / 2, lo, thick, len) : box(lo, m - thick / 2, len, thick))}</g>`;
      const under = Math.max(q.from, q.to) <= 0 && q.value !== 0; // a bar on the negative side carries its number on its outer end
      if (vertical) {
        if (width(texts[k]) <= band - 3) s += label(m, under ? lo + len + 9 : lo - 8, texts[k], { cls: 'kcx__val', anchor: 'middle' });
        s += cut.draw(k, q.name, m, H - 9, W);
      } else {
        if (beside) s += label(under ? lo - 5 : lo + len + 5, m, texts[k], { cls: 'kcx__val', anchor: under ? 'end' : 'start' });
        s += label(nameWidth - 8, m, fitText(q.name, nameWidth - 8, width), { cls: 'kcx__cat', anchor: 'end', full: q.name });
      }
    });
    return s + `<path class='kcx__zero' d='${vertical ? `M${r2(x0)} ${r2(at(0))}H${r2(x1)}` : `M${r2(at(0))} ${r2(y0)}V${r2(y1)}`}'/>`;
  };
  const desc = steps.map((q) => (q.kind === 'total' ? `${q.name}: ${words.total.toLowerCase()} ${fmt(q.value)}` : `${q.name}: ${signed(q.value)}, ${words.running.toLowerCase()} ${fmt(q.to)}`)).join('; ') + '.';
  return drawing({ fn: FN, chart: 'waterfall', title, W, H, o, env, points, empty, seed: steps, body, desc, attrs: ` data-kc-orientation='${vertical ? 'vertical' : 'horizontal'}'`,
    table: o.table ? plainTable(title, ['', words.change, words.running], steps.map((q) => [q.name, q.kind === 'total' ? '' : signed(q.value), fmt(q.to)])) : '' });
}

/** One drawing, two looks: "plain" takes its colours, type and text sizes from plain-css.mjs. */
export const WATERFALL_STYLES = { city, plain: city };
function build(data, options, env = {}) {
  const o = options ?? {};
  return WATERFALL_STYLES[pickStyle(FN, o, WATERFALL_STYLES, 'city')](data, o, env);
}
/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderWaterfallChart = (data, options) => build(data, options).html;
export const mountWaterfallChart = (target, data, options) => mountChart('mountWaterfallChart', build, target, data, options);

export const EXAMPLE_WATERFALL = Object.freeze({
  data: { steps: [{ name: '2024', value: 48.2, type: 'total' }, { name: 'Fares', value: 6.4 }, { name: 'Freight', value: 2.1 }, { name: 'Refunds', value: -3.8 }, { name: 'Strike', value: -2.8 }, { name: '2025', type: 'total' }] },
  options: { style: 'city', title: 'Revenue from 2024 to 2025, million' },
});
