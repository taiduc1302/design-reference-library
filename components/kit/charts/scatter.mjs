/**
 * Scatter chart — renderScatterChart(data, options) / mountScatterChart(target, data, options).
 *
 * data    { series: [{ name, points: [{ x, y, label? }] }] } — up to three groups, each with its own colour and shape.
 *         A point without x or y is not drawn; a note in the chart and the text alternative say how many there are.
 * options xLabel, yLabel (what the axes measure), xFormat, yFormat (like options.format), xAxis, yAxis: { min, max, zero },
 *         labels: 'none', 'all' or a list of point labels; a label that would cover another one is left out
 */
import { fail, pickStyle, sizeOption, numberFormat, numberOrNull, mountChart, r2 } from './core.mjs';
import { niceAxis, drawable } from './scale.mjs';
import { SLOTS, colorOf, markStyle, flag, needHeight, wordsOption, ruler, fitText, label, axisLabels, legend, grid, spacedAxis, plainTable, drawing } from './marks.mjs';

const FN = 'renderScatterChart';
export const SCATTER_LIMITS = Object.freeze({ maxSeries: 3, maxPoints: 500 });
const WORDS = Object.freeze({ points: 'points', missing: 'Points without data', more: 'more' });

/** Shapes of equal weight around a centre: circle, square, triangle. */
const SHAPES = [
  (x, y) => `M${r2(x - 4.5)} ${r2(y)}a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0z`,
  (x, y) => `M${r2(x - 4)} ${r2(y - 4)}h8v8h-8z`,
  (x, y) => `M${r2(x)} ${r2(y - 5.4)}L${r2(x + 5.2)} ${r2(y + 3.8)}H${r2(x - 5.2)}z`,
];
const dot = (k, x, y, extra = '') => `<path class='kcm kcm-dot' d='${SHAPES[k](x, y)}'${extra}/>`;

function pointsOf(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(FN, 'data must be an object like { series: [{ name, points: [{ x, y }] }] }');
  const list = data.series ?? [];
  if (!Array.isArray(list)) fail(FN, `data.series must be an array of { name, points }, got ${JSON.stringify(list)}`);
  if (list.length > SCATTER_LIMITS.maxSeries) fail(FN, `data.series has ${list.length} groups; the chart draws at most ${SCATTER_LIMITS.maxSeries}, because any two of them can lie side by side. Use one chart per group`);
  let count = 0;
  const series = list.map((s, i) => {
    if (!s || typeof s !== 'object' || typeof s.name !== 'string' || !s.name.trim()) fail(FN, `data.series[${i}].name must be a non-empty string`);
    if (!Array.isArray(s.points)) fail(FN, `data.series[${i}].points ("${s.name}") must be an array of { x, y }, got ${JSON.stringify(s.points)}`);
    count += s.points.length;
    return { name: s.name, points: s.points.map((p, j) => {
      const path = `data.series[${i}].points[${j}]`;
      if (!p || typeof p !== 'object') fail(FN, `${path} must be an object { x, y, label? }, got ${JSON.stringify(p)}`);
      if (p.label !== undefined && typeof p.label !== 'string') fail(FN, `${path}.label must be a string, got ${JSON.stringify(p.label)}`);
      return { x: numberOrNull(FN, p.x, `${path}.x`), y: numberOrNull(FN, p.y, `${path}.y`), label: p.label ?? '' };
    }) };
  });
  if (count > SCATTER_LIMITS.maxPoints) fail(FN, `data has ${count} points; the chart draws at most ${SCATTER_LIMITS.maxPoints}. Draw a sample or summarise the data`);
  return series;
}
function axisOption(name, value) {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) fail(FN, `options.${name} must be { min, max, zero }, got ${JSON.stringify(value)}`);
  for (const k of ['min', 'max']) if (value[k] !== undefined && (typeof value[k] !== 'number' || !Number.isFinite(value[k]) || !drawable(value[k]))) fail(FN, `options.${name}.${k} must be a finite number, got ${JSON.stringify(value[k])}`);
  return { min: value.min, max: value.max, zero: flag(FN, `${name}.zero`, value.zero, false) };
}
/** Axis over the values that keeps every point off the frame; a fixed end must leave no point outside. */
function axisOver(name, values, option, count) {
  const lo = Math.min(...values); const hi = Math.max(...values);
  if (option.min > lo || option.max < hi) fail(FN, `options.${name} leaves points outside the chart: the values run from ${lo} to ${hi}`);
  if (option.min !== undefined && option.min === option.max) fail(FN, `options.${name}.min and max are both ${option.min}`);
  return niceAxis(lo, hi, { zero: false, ...option, count });
}

function city(series, o, env) {
  const title = o.title ?? (series.length ? series.map((s) => s.name).join(', ') : 'Scatter chart');
  const words = wordsOption(FN, o.words, WORDS);
  const width = ruler(FN, o, env);
  const [xo, yo] = [{ ...o, format: o.xFormat ?? o.format }, { ...o, format: o.yFormat ?? o.format }];
  const [fx, fy] = [numberFormat(FN, xo, { decimals: 1 }), numberFormat(FN, yo, { decimals: 1 })];
  const [xName, yName] = [o.xLabel ?? 'x', o.yLabel ?? 'y'].map(String);
  const [xa, ya] = [axisOption('xAxis', o.xAxis), axisOption('yAxis', o.yAxis)];
  const wanted = o.labels === undefined || o.labels === false ? 'none' : o.labels === true ? 'all' : o.labels;
  if (wanted !== 'none' && wanted !== 'all' && !(Array.isArray(wanted) && wanted.every((l) => typeof l === 'string'))) fail(FN, `options.labels must be "none", "all" or a list of point labels, got ${JSON.stringify(o.labels)}`);
  const all = series.flatMap((s, k) => s.points.map((p) => ({ ...p, k, series: s.name })));
  if (Array.isArray(wanted)) for (const l of wanted) if (all.length && !all.some((p) => p.label === l)) fail(FN, `options.labels names "${l}", which no point has`);
  const drawn = all.filter((p) => p.x !== null && p.y !== null);
  const missing = all.length - drawn.length;
  const empty = !drawn.length;

  const { width: W, height: H } = sizeOption(FN, o, env, { width: 557, height: 320 }, { width: 200, height: 160 });
  const items = [...(series.length > 1 && flag(FN, 'legend', o.legend, true) ? series.map((s, k) => ({ name: s.name, key: (x, y) => `<g${markStyle(SLOTS[k])}>${dot(k, x + 5, y)}</g>` })) : []), ...(missing ? [{ name: `${words.missing}: ${missing}` }] : [])];
  const top = legend(items, { width: W, text: width });
  const yAxis = empty ? null : axisOver('yAxis', drawn.map((p) => p.y), ya, 5);
  const yTicks = empty ? [] : axisLabels(FN, yo, yAxis.ticks);
  const left = (texts) => Math.max(8 + Math.max(0, ...yTicks.map(width)), texts.length ? width(texts[0]) / 2 + 1 : 0); // room for the numbers of the y axis and for half of the first number of the x axis
  const right = (texts) => W - Math.max(8, texts.length ? width(texts.at(-1)) / 2 + 1 : 0);
  const { axis: xAxis, ticks: xTicks } = empty ? { axis: null, ticks: [] } : spacedAxis(Math.max(2, Math.min(7, Math.floor((W - left([])) / 70))), (count) => axisOver('xAxis', drawn.map((p) => p.x), xa, count), (ticks) => axisLabels(FN, xo, ticks), (texts) => [left(texts), right(texts)], width);
  const x0 = left(xTicks); const x1 = right(xTicks);
  if (!empty) needHeight(FN, H, top.height + 98, 'the legend and the plot');
  const y0 = top.height + 22; // the name of the y axis stands above it
  const y1 = H - 36; // tick labels, then the name of the x axis
  const px = (v) => x0 + ((v - xAxis.min) / (xAxis.max - xAxis.min)) * (x1 - x0);
  const py = (v) => y1 - ((v - yAxis.min) / (yAxis.max - yAxis.min)) * (y1 - y0);

  // points at the same place share one tooltip; the arrow keys walk from left to right
  const spots = new Map();
  for (const p of [...drawn].sort((a, b) => a.x - b.x || a.y - b.y)) { const key = `${r2(px(p.x))} ${r2(py(p.y))}`; if (!spots.has(key)) spots.set(key, []); spots.get(key).push(p); }
  const points = [...spots.values()].map((list, i) => ({ index: i, x: px(list[0].x), y: py(list[0].y), w: 10, h: 10,
    title: list.length > 1 ? `${list.length} ${words.points}` : list[0].label || list[0].series,
    rows: [...(list.length > 1 || list[0].label ? list.slice(0, 5).map((p) => ({ name: list.length > 1 && p.label ? p.label : p.series, value: '', color: colorOf(SLOTS[p.k]) })) : []), ...(list.length > 5 ? [{ name: `+${list.length - 5} ${words.more}`, value: '', color: 'transparent' }] : []),
      { name: xName, value: fx(list[0].x), color: 'transparent' }, { name: yName, value: fy(list[0].y), color: 'transparent' }] }));

  const body = () => {
    let s = top.svg + label(0, top.height + 7, fitText(yName, W - 2, width), { cls: 'kcx__axis', full: yName }) + label(x1, H - 6, fitText(xName, x1 - 2, width), { cls: 'kcx__axis', anchor: 'end', full: xName });
    s += grid(yAxis, yTicks, { at: py, vertical: true, from: x0, to: x1, labelAt: x0 - 6 }) + grid(xAxis, xTicks, { at: px, vertical: false, from: y0, to: y1, labelAt: y1 + 13 });
    if (xAxis.min < 0 && xAxis.max > 0) s += `<path class='kcx__zero' d='M${r2(px(0))} ${r2(y0)}V${r2(y1)}'/>`;
    if (yAxis.min < 0 && yAxis.max > 0) s += `<path class='kcx__zero' d='M${r2(x0)} ${r2(py(0))}H${r2(x1)}'/>`;
    series.forEach((_, k) => { s += `<g${markStyle(SLOTS[k])}>${drawn.filter((p) => p.k === k).map((p) => dot(k, px(p.x), py(p.y))).join('')}</g>`; });
    if (wanted === 'none') return s;
    // labels right, left, above or below their point, inside the plot, where they cover neither a point nor another label
    const taken = drawn.map((p) => [px(p.x) - 5, py(p.y) - 5, px(p.x) + 5, py(p.y) + 5]);
    const free = (b) => b[0] >= x0 - 2 && b[2] <= W && b[1] >= y0 - 6 && b[3] <= y1 + 2 && !taken.some((t) => b[0] < t[2] + 2 && b[2] > t[0] - 2 && b[1] < t[3] && b[3] > t[1]);
    for (const p of drawn) {
      if (!p.label || (Array.isArray(wanted) && !wanted.includes(p.label))) continue;
      const w = width(p.label); const x = px(p.x); const y = py(p.y);
      const spot = [[x + 8, y, 'start', x + 8], [x - 8, y, 'end', x - 8 - w], [x, y - 12, 'middle', x - w / 2], [x, y + 12, 'middle', x - w / 2]].map((c) => ({ c, b: [c[3], c[1] - 6, c[3] + w, c[1] + 6] })).find((q) => free(q.b));
      if (!spot) continue;
      taken.push(spot.b);
      s += label(spot.c[0], spot.c[1], p.label, { cls: 'kcx__cat', anchor: spot.c[2] });
    }
    return s;
  };

  const range = (list, f) => `${f(Math.min(...list))} – ${f(Math.max(...list))}`;
  const said = drawn.length <= 24 ? drawn.map((p) => `${p.label || p.series}${p.label && series.length > 1 ? ` (${p.series})` : ''}: ${xName} ${fx(p.x)}, ${yName} ${fy(p.y)}`).join('; ')
    : series.map((s, k) => { const own = drawn.filter((p) => p.k === k); return own.length ? `${s.name} (${own.length}): ${xName} ${range(own.map((p) => p.x), fx)}, ${yName} ${range(own.map((p) => p.y), fy)}` : `${s.name} (0)`; }).join('; ');
  return drawing({ fn: FN, chart: 'scatter', title, W, H, o, env, points, empty, body, seed: series, desc: `${said}.${missing ? ` ${words.missing}: ${missing}.` : ''}`, extra: { hitRadius: 24 },
    table: o.table ? plainTable(title, ['', xName, yName], all.map((p) => [p.label || p.series, p.x === null ? '' : fx(p.x), p.y === null ? '' : fy(p.y)])) : '' });
}

/** One drawing, two looks: "plain" takes its colours, type and text sizes from plain-css.mjs. */
export const SCATTER_STYLES = { city, plain: city };
function build(data, options, env = {}) {
  const o = options ?? {};
  const style = pickStyle(FN, o, SCATTER_STYLES, 'city');
  return SCATTER_STYLES[style](pointsOf(data), o, env);
}
/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderScatterChart = (data, options) => build(data, options).html;
export const mountScatterChart = (target, data, options) => mountChart('mountScatterChart', build, target, data, options);

export const EXAMPLE_SCATTER = Object.freeze({
  data: { series: [
    { name: 'City routes', points: [{ label: 'Harbour Loop', x: 71, y: 412 }, { label: 'North Quay', x: 58, y: 388 }, { label: 'Airport Link', x: 76, y: 361 }] },
    { name: 'Island routes', points: [{ label: 'Lighthouse Line', x: 57, y: 455 }, { label: 'Island Hopper', x: 54, y: 530 }, { label: 'Estuary Shuttle', x: 56, y: 296 }] }] },
  options: { style: 'city', title: 'Emissions per crossing against the load factor, by route', xLabel: 'Load factor, %', yLabel: 'kg CO2e per crossing', format: { decimals: 0 }, labels: 'all' },
});
