/**
 * Line chart — renderLineChart(data, options) / mountLineChart(target, data, options).
 *
 * data    { categories: (string|number)[], series: [{ name, values: (number|null)[], role? }] }
 *         role: 'primary' (markers + data labels), 'benchmark' (dashed, no markers), 'series' (plain line).
 * styles  'city'           Executive Summary line chart of the City Sustainability Scorecard (Power BI native look)
 *         'city-temporal'  Temporal Analysis chart of the same report: title, subtitle, right-hand value axis
 *         'assisted'       line and area chart of the Assisted Report (assisted.mjs): nice value axis, dark or paper surface
 *         'plain'          line and area chart in the neutral look of the other kits (plain.mjs), no stylesheet needed
 *         'peaches'        trend chart of the Peaches report (peaches.mjs): one line, call-outs for the highest and lowest value
 *
 * Geometry, colours and label rules come from the fidelity ports (see README.md, derivedFrom).
 */
import { LINE_CHART, monotonePath, labelIndexes, niceStep } from '../../fidelity/city-dashboard/city-native.mjs';
import { smartAxis } from '../../fidelity/city-dashboard/city-data.mjs';
import { TEMPORAL_CHART, autoAxis } from '../../fidelity/city-dashboard/city-report-native.mjs';
import { assistedLine } from './assisted.mjs';
import { peachesLine } from './peaches.mjs';
import { plainLine } from './plain.mjs';
import { esc, r2, fail, pickStyle, sizeOption, seriesData, numberFormat, describeSeries, srTable, shell, mountChart, approxTextWidth, truncate, labelChars } from './core.mjs';
import { ticksBetween } from './scale.mjs';

const FN = 'renderLineChart';

/** City palette for series beyond the first: the report's secondary accents (design-systems/city.css --city-chart-2…4). */
export const CITY_SERIES_COLORS = Object.freeze(['#1874CA', '#4A9B9B', '#C75B5B', '#E67E22']);
const BENCH_DASHES = ['5 4', '2 3'];
const LEGEND_FONT = "italic 400 10.67px 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

const nextNice = (step) => {
  const mag = 10 ** Math.floor(Math.log10(step));
  const n = step / mag;
  return (n < 2 ? 2 : n < 5 ? 5 : 10) * mag;
};

/** Value axis from options.axis: 'smart' (the report's "Y Axis Min/Max Smart" measure), 'data', or { min, max }. */
export function resolveAxis(fn, option, values, fallback = 'smart') {
  const mode = option ?? fallback;
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 1;
  if (mode === 'smart') {
    const a = smartAxis(values.map((v) => ({ city: v, benchmark: null })));
    return { min: a.min ?? lo, max: a.max ?? hi };
  }
  if (mode === 'data') return { min: lo, max: hi };
  if (mode && typeof mode === 'object') {
    for (const k of ['min', 'max']) if (mode[k] !== undefined && mode[k] !== null && (typeof mode[k] !== 'number' || !Number.isFinite(mode[k]))) fail(fn, `options.axis.${k} must be a finite number, got ${String(mode[k])}`);
    const min = mode.min ?? lo; const max = mode.max ?? hi;
    if (min > max) fail(fn, `options.axis.min (${min}) must not be greater than options.axis.max (${max})`);
    const { step } = mode;
    if (step !== undefined && step !== null) {
      if (typeof step !== 'number' || !Number.isFinite(step) || step <= 0) fail(fn, `options.axis.step must be a positive number, got ${String(step)}`);
      if ((max - min) / step > 100) fail(fn, `options.axis.step (${step}) gives more than 100 ticks between ${min} and ${max}`);
    }
    return { min, max, step };
  }
  return fail(fn, `options.axis must be "smart", "data" or { min, max }, got ${JSON.stringify(mode)}`);
}

/**
 * Label-density rule. The report labels the first, the last and every local extreme of the primary series
 * (labelIndexes — MEASURED "density 20" behaviour); when those labels would overlap at the drawn size the
 * least prominent ones are dropped: last, first, highest and lowest are kept first, then the sharpest turns.
 */
export function labelPlan(values, xs, ys, widths, mode = 'auto') {
  if (mode === false || mode === 'none') return [];
  const present = values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  if (mode === 'all') return present;
  const idx = labelIndexes(values);
  if (idx.length < 2) return idx;
  const hi = idx.reduce((a, b) => (values[b] > values[a] ? b : a));
  const lo = idx.reduce((a, b) => (values[b] < values[a] ? b : a));
  const turn = (i) => Math.abs(values[i] - (values[i - 1] ?? values[i])) + Math.abs(values[i] - (values[i + 1] ?? values[i]));
  const rank = (i) => (i === idx.at(-1) ? 4e9 : i === idx[0] ? 3e9 : i === hi ? 2e9 : i === lo ? 1e9 : 0) + turn(i);
  const kept = [];
  for (const i of [...idx].sort((a, b) => rank(b) - rank(a))) {
    if (!kept.some((k) => Math.abs(xs[k] - xs[i]) < (widths[k] + widths[i]) / 2 + 3 && Math.abs(ys[k] - ys[i]) < 12)) kept.push(i);
  }
  return kept.sort((a, b) => a - b);
}

/** Keep a centred label inside [0, width]: returns the x and an anchor override when it would be cut off. */
function fitText(x, w, width) {
  if (x - w / 2 < 1) return { x: 1, style: " style='text-anchor:start'" };
  if (x + w / 2 > width - 1) return { x: width - 1, style: " style='text-anchor:end'" };
  return { x, style: '' };
}

/**
 * Path of one series: a missing value breaks the line. A value alone between two gaps is shown by its marker;
 * where the series has none (benchmarks, dense lines) it gets a 4 px stroke.
 */
function gapPath(pts, marked) {
  const runs = [];
  for (const p of pts) { if (runs.at(-1)?.at(-1)[2] === p[2] - 1) runs.at(-1).push(p); else runs.push([p]); }
  return runs.map((run) => (run.length > 1 || marked ? monotonePath(run) : `M${r2(run[0][0] - 2)},${r2(run[0][1])}h4`)).join('');
}

function categoryScale(norm, x0, x1) {
  const c = norm.categories;
  const n = c.length;
  const numeric = n > 0 && c.every((v, i) => typeof v === 'number' && Number.isInteger(v) && (i === 0 || v > c[i - 1]));
  const first = numeric ? c[0] : 0;
  const last = numeric ? c[n - 1] : n - 1;
  const sx = (v) => (last === first ? (x0 + x1) / 2 : x0 + ((v - first) / (last - first)) * (x1 - x0));
  return { numeric, first, last, at: (i) => sx(numeric ? c[i] : i), sx, spacing: n > 1 ? (x1 - x0) / (n - 1) : x1 - x0 };
}

// ------------------------------------------------------------------ style: city
function cityLine(norm, o, env) {
  const C = LINE_CHART;
  const { width, height } = sizeOption(FN, o, env, C.ref, { width: 200, height: 140 });
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const title = o.title ?? 'Line chart';
  const table = o.table ? srTable(norm, fmt, title) : '';
  const wrap = (svg, extra = {}) => {
    const html = shell({ chart: 'line', style: 'city', rootClass: 'cty', title, canvas: svg, table, env, interactive: extra.points?.length > 0, attrs: norm.empty ? " data-empty='true'" : '' });
    return { html, canvas: svg, width, height, points: [], hit: 'x', ...extra };
  };
  if (norm.empty) {
    return wrap(`<svg class='cty-line' viewBox='0 0 ${width} ${height}' width='${width}' height='${height}' role='img' aria-label='${esc(title)}: no data'>` +
      `<text class='cty-line__label' x='${r2(width / 2)}' y='${r2(height / 2)}'>${esc(o.emptyText ?? 'No data')}</text></svg>`);
  }
  const n = norm.labels.length;
  const x0 = C.padding.left + C.xInsetLeft;
  const x1 = width - C.padding.right - C.xInsetRight;

  // Legend rows (right-aligned, the report's italic 8pt legend). The port places each marker by an estimated text
  // width of 5.05 px per character (MEASURED for the report's two legend strings, i.e. the real width + the 6.4 px
  // the author leaves between marker and text). Other strings use their real width + 6.4; a result within 2.5 px of
  // the port's estimate snaps to it, so the report's own legend is reproduced exactly.
  const showLegend = o.legend ?? norm.series.length > 1;
  const legendRight = width - C.padding.right - C.legendRight;
  const avail = legendRight - 4;
  const legendWidth = (name) => {
    const est = name.length * 5.05;
    const real = (env?.measure ? env.measure(name, LEGEND_FONT) : approxTextWidth(name, 10.67) * 0.92) + 6.4;
    return Math.abs(real - est) <= 2.5 ? est : real;
  };
  const rows = [];
  if (showLegend) {
    let row = []; let used = 0;
    for (const s of norm.series) {
      let name = s.name;
      while (name.length > 4 && legendWidth(name) + 15 > avail) name = truncate(name, name.length - 1);
      const w = legendWidth(name);
      if (row.length && used + w + 15 > avail) { rows.push(row); row = []; used = 0; }
      row.push({ s, name, w }); used += w + 15;
    }
    if (row.length) rows.push(row);
  }
  const top = C.plotTop;
  const bottom = height - C.plotBottom - Math.max(0, rows.length - 1) * 14;

  const all = norm.series.flatMap((s) => s.values).filter((v) => v !== null);
  const axis = resolveAxis(FN, o.axis, all);
  const sy = (v) => (axis.max === axis.min ? (top + bottom) / 2 : bottom - ((v - axis.min) / (axis.max - axis.min)) * (bottom - top));
  const X = categoryScale(norm, x0, x1);

  // Category ticks: about one label per 110 px (MEASURED), thinned further when the labels are wider than a year.
  const maxChars = labelChars(FN, o, 18);
  let shown = norm.labels.map((l) => truncate(l, maxChars));
  const labelW = Math.max(...shown.map((l) => approxTextWidth(l, 12)));
  const span = X.last - X.first;
  let step = Math.max(1, niceStep(span, Math.floor((x1 - x0) / 110)));
  while (span > 0 && step < span && step * ((x1 - x0) / span) < labelW + 10) step = nextNice(step);
  if (span > 0) {
    // Room of one tick label: its own slot, and (the first/last label is pushed inside the chart) the neighbour's edge.
    const slot = step * ((x1 - x0) / span);
    const room = Math.min(slot - 8, (x0 + slot - 9) / 1.5);
    if (labelW > room) shown = shown.map((l) => truncate(l, Math.max(3, Math.floor(room / 6))));
  }
  const ticks = [];
  if (X.numeric) { for (let v = Math.ceil(X.first / step) * step; v <= X.last; v += step) ticks.push({ x: X.sx(v), text: String(v) }); }
  else { for (let i = 0; i < n; i += step) ticks.push({ x: X.at(i), text: shown[i], full: norm.labels[i] }); }

  const colorOf = [];
  let extra = 0; let benches = 0;
  const drawn = norm.series.map((s, k) => {
    const pts = s.values.map((v, i) => (v === null ? null : [X.at(i), sy(v), i])).filter(Boolean);
    if (s.role === 'primary') { colorOf[k] = `var(--kc-series-1, ${CITY_SERIES_COLORS[0]})`; return { s, k, pts, cls: 'cty-line__city', dot: 'cty-line__dot', legend: 'cty-legend__city', style: '' }; }
    if (s.role === 'benchmark') {
      const b = benches++;
      colorOf[k] = `var(--kc-benchmark, ${C.colors.benchmark})`;
      return { s, k, pts, cls: 'cty-line__bench', legend: 'cty-legend__bench', dash: BENCH_DASHES[b % BENCH_DASHES.length], style: '' };
    }
    extra += 1;
    const color = `var(--kc-series-${extra + 1}, ${CITY_SERIES_COLORS[extra % CITY_SERIES_COLORS.length]})`;
    colorOf[k] = color;
    return { s, k, pts, cls: 'cty-line__city', dot: 'cty-line__dot', legend: 'cty-legend__city', style: ` style='stroke:${color}' data-kc-s='${extra + 1}'`, fill: ` style='fill:${color}' data-kc-s='${extra + 1}'` };
  });
  const primary = drawn.find((d) => d.s.role === 'primary');

  // Data labels: primary series only (labels.show on "Selected City" in the report).
  let labelIdx = [];
  if (primary) {
    const xs = norm.labels.map((_, i) => X.at(i));
    const ys = primary.s.values.map((v) => (v === null ? 0 : sy(v)));
    const ws = primary.s.values.map((v) => (v === null ? 0 : approxTextWidth(fmt(v), 10.67)));
    labelIdx = labelPlan(primary.s.values, xs, ys, ws, o.labels ?? 'auto');
  }
  // Markers on every point while they have room; otherwise only where a label marks the point.
  const dense = X.spacing < C.markerRadius * 2 + 2;
  const dots = (d) => d.pts.filter(([, , i]) => !dense || (d === primary && labelIdx.includes(i)))
    .map(([x, y, i]) => `<circle class='${d.dot}' cx='${r2(x)}' cy='${r2(y)}' r='${C.markerRadius}'${d.fill ?? ''}><title>${esc(d === primary ? '' : d.s.name + ', ')}${esc(norm.labels[i])}: ${esc(fmt(d.s.values[i]))}</title></circle>`).join('');
  const path = (d) => `<path class='${d.cls}' d='${gapPath(d.pts, d.dot && !dense)}'${d.dash ? ` stroke-dasharray='${d.dash}'` : ''}${d.style}/>`;
  const order = [...drawn.filter((d) => d.s.role === 'benchmark'), ...drawn.filter((d) => d.s.role === 'series'), ...(primary ? [primary] : [])];

  const legend = rows.map((row, ri) => {
    let cursor = 0; let g = '';
    for (const item of [...row].reverse()) {
      const d = drawn[norm.series.indexOf(item.s)];
      const w = item.w;
      g += `<text class='cty-legend__text' text-anchor='end' x='${cursor ? `-${r2(cursor)}` : '0'}' y='0'>${esc(item.name)}</text>` +
        `<circle class='${d.legend}' r='4.5' cx='-${r2(cursor + w + 8)}' cy='-3.4'${d.fill ?? ''}/>`;
      cursor += w + 15;
    }
    return `<g class='cty-legend' transform='translate(${r2(legendRight)},${r2(height - C.legendBaseline - (rows.length - 1 - ri) * 14)})'>${g}</g>`;
  }).join('');

  const svg = `<svg class='cty-line' viewBox='0 0 ${width} ${height}' width='${width}' height='${height}' role='img' aria-label='${esc(title)}'><desc>${esc(o.description ?? describeSeries(norm, fmt))}</desc>` +
    ticks.map((t) => `<line class='cty-line__grid' x1='${r2(t.x)}' x2='${r2(t.x)}' y1='${r2(top)}' y2='${r2(bottom)}'/>`).join('') +
    ticks.map((t) => { const f = fitText(t.x, approxTextWidth(t.text, 12), width); return `<text class='cty-line__tick' x='${r2(f.x)}' y='${r2(bottom + C.axisLabelGap)}'${f.style}>${esc(t.text)}${t.full && t.full !== t.text ? `<title>${esc(t.full)}</title>` : ''}</text>`; }).join('') +
    order.map(path).join('') +
    drawn.filter((d) => d.dot && d !== primary).map(dots).join('') + (primary ? dots(primary) : '') +
    (primary ? labelIdx.map((i) => { const text = fmt(primary.s.values[i]); const f = fitText(X.at(i), approxTextWidth(text, 10.67), width); return `<text class='cty-line__label' x='${r2(f.x)}' y='${r2(sy(primary.s.values[i]) - C.labelOffset)}'${f.style}>${esc(text)}</text>`; }).join('') : '') +
    legend + '</svg>';

  const points = norm.labels.map((label, i) => {
    const y = norm.series.map((s) => s.values[i]).find((v) => v !== null);
    if (y === undefined) return null;
    const lead = primary && primary.s.values[i] !== null ? primary.s.values[i] : y;
    return { index: i, x: X.at(i), y: sy(lead), title: label, rows: norm.series.map((s, k) => ({ name: s.name, value: s.values[i] === null ? '–' : fmt(s.values[i]), color: colorOf[k], dashed: s.role === 'benchmark' })) };
  }).filter(Boolean);
  return wrap(svg, { points });
}

// ------------------------------------------------------------------ style: city-temporal
function cityTemporalLine(norm, o, env) {
  const C = TEMPORAL_CHART;
  const { width, height } = sizeOption(FN, o, env, C.ref, { width: 220, height: 150 });
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const title = o.title ?? 'Line chart';
  const subtitle = o.subtitle ?? '';
  const table = o.table ? srTable(norm, fmt, title) : '';
  const right = C.ref.width - C.bandRight; // 39.5: value-label column on the right
  const bandRight = width - right;
  const plotBottom = height - (C.ref.height - C.plotBottom);
  const catY = height - (C.ref.height - C.categoryLabelY);
  const valueX = width - (C.ref.width - C.valueLabelX);
  const all = norm.series.flatMap((s) => s.values).filter((v) => v !== null);
  let ax = null;
  if (all.length) {
    if (o.axis && typeof o.axis === 'object') { const a = resolveAxis(FN, o.axis, all); ax = { min: a.min, max: a.max, step: a.step ?? autoAxis([a.min, a.max]).step }; }
    else if (o.axis === 'smart') { const a = resolveAxis(FN, 'smart', all); ax = { ...a, step: autoAxis([a.min, a.max]).step }; }
    else if (o.axis === undefined || o.axis === 'auto' || o.axis === 'data') ax = autoAxis(all);
    else fail(FN, `options.axis must be "auto", "smart" or { min, max, step }, got ${JSON.stringify(o.axis)}`);
    if (!(ax.step > 0 && Number.isFinite(ax.min))) ax = { min: Math.min(...all), max: Math.max(...all), step: 0 }; // equal values too large to tell apart from value ± 1
  }
  const n = Math.max(1, norm.labels.length);
  const band = (bandRight - C.bandLeft) / n;
  const sx = (i) => C.bandLeft + band * (i + 0.5);
  const sy = (v) => (!ax || ax.max === ax.min ? (C.plotTop + plotBottom) / 2 : plotBottom - ((v - ax.min) / (ax.max - ax.min)) * (plotBottom - C.plotTop));
  const ticks = ax ? ticksBetween(ax.min, ax.max, ax.step) : []; // the port's axisTicks without its rounding to two decimals
  // Axis labels drop the decimals of whole numbers ("60", "57.5"), as the port does.
  const fmt0 = numberFormat(FN, { ...o, format: typeof o.format === 'object' && o.format ? { ...o.format, decimals: 0 } : o.format }, { decimals: 0 });
  const axisLabel = (v) => (Number.isInteger(v) ? fmt0(v) : fmt(v));
  // Category labels: every one while they fit their band (as in the report), otherwise every k-th.
  const maxChars = labelChars(FN, o, 14);
  const shown = norm.labels.map((l) => truncate(l, maxChars));
  const labelW = Math.max(0, ...shown.map((l) => approxTextWidth(l, 12)));
  const every = Math.max(1, Math.ceil((labelW + 6) / band));
  let extra = 0;
  const colorOf = [];
  const drawn = norm.series.map((s, k) => {
    const pts = s.values.map((v, i) => (v === null ? null : [sx(i), sy(v), i])).filter(Boolean);
    if (s.role === 'benchmark') { colorOf[k] = `var(--kc-benchmark, ${C.colors.bench})`; return { s, pts, bench: true }; }
    if (s.role === 'primary') { colorOf[k] = `var(--kc-series-1, ${C.colors.city})`; return { s, pts, style: '', fill: '' }; }
    extra += 1;
    const color = `var(--kc-series-${extra + 1}, ${CITY_SERIES_COLORS[extra % CITY_SERIES_COLORS.length]})`;
    colorOf[k] = color;
    return { s, pts, style: ` style='stroke:${color}' data-kc-s='${extra + 1}'`, fill: ` style='fill:${color}' data-kc-s='${extra + 1}'` };
  });
  const dense = band < C.markerRadius * 4;
  const opacity = o.benchmarkOpacity ?? C.benchOpacity.default;
  if (typeof opacity !== 'number' || !(opacity >= 0 && opacity <= 1)) fail(FN, `options.benchmarkOpacity must be a number from 0 to 1, got ${JSON.stringify(opacity)}`);
  const label = subtitle ? `${title}. ${subtitle}` : title;
  const body = norm.empty
    ? `<text class='cty-tc__cat' x='${r2(width / 2)}' y='${r2((C.plotTop + plotBottom) / 2)}'>${esc(o.emptyText ?? 'No data')}</text>`
    : ticks.map((v) => `<line class='cty-tc__grid' x1='${C.gridLeft}' x2='${r2(bandRight)}' y1='${r2(sy(v))}' y2='${r2(sy(v))}'/>` +
        `<text class='cty-tc__value' x='${r2(valueX)}' y='${r2(sy(v))}'>${esc(axisLabel(v))}</text>`).join('') +
      norm.labels.map((c, i) => (i % every ? '' : `<text class='cty-tc__cat' x='${r2(sx(i))}' y='${r2(catY)}'>${esc(shown[i])}</text>`)).join('') +
      drawn.filter((d) => d.bench).map((d) => `<path class='cty-tc__bench' d='${gapPath(d.pts, false)}' stroke-dasharray='${C.dash}' stroke-opacity='${opacity}'/>`).join('') +
      drawn.filter((d) => !d.bench).reverse().map((d) => `<path class='cty-tc__city' d='${gapPath(d.pts, !dense)}'${d.style}/>`).join('') +
      drawn.filter((d) => !d.bench).reverse().map((d) => (dense ? '' : d.pts.map(([x, y, i]) => `<circle class='cty-tc__dot' cx='${r2(x)}' cy='${r2(y)}' r='${C.markerRadius}'${d.fill}><title>${esc(norm.labels[i])}: ${esc(fmt(d.s.values[i]))}</title></circle>`).join(''))).join('');
  const svg = `<svg class='cty-tc__plot' viewBox='0 ${C.viewTop} ${width} ${height - C.viewTop}' width='${width}' height='${height - C.viewTop}' role='img' aria-label='${esc(norm.empty ? `${label}: no data` : label)}'><desc>${esc(o.description ?? describeSeries(norm, fmt))}</desc>${body}</svg>`;
  const color = o.titleColor && /^#[0-9a-f]{3,8}$/i.test(o.titleColor) ? o.titleColor : null;
  const canvas = `<figure class='cty-tc' style='--cty-tc-sub-gap:${Number.isFinite(o.subtitleGap) ? o.subtitleGap : 4}px'>` +
    `<figcaption class='cty-tc__head'><span class='cty-tc__title'${color ? ` style='color:${color}'` : ''}>${esc(title)}</span><span class='cty-tc__sub'>${esc(subtitle)}</span></figcaption>${svg}</figure>`;
  const points = norm.empty ? [] : norm.labels.map((c, i) => {
    const v = norm.series.map((s) => s.values[i]).find((x) => x !== null);
    return v === undefined ? null : { index: i, x: sx(i), y: sy(v) - C.viewTop, title: c, rows: norm.series.map((s, k) => ({ name: s.name, value: s.values[i] === null ? '–' : fmt(s.values[i]), color: colorOf[k], dashed: s.role === 'benchmark' })) };
  }).filter(Boolean);
  const html = shell({ chart: 'line', style: 'city-temporal', rootClass: 'cty', title, canvas, table, env, interactive: points.length > 0, attrs: norm.empty ? " data-empty='true'" : '' });
  // The SVG starts 56 px below the figure's top (absolute layout of the port): tell the mount where it sits.
  return { html, canvas, width, height: height - C.viewTop, points, hit: 'x' };
}

// ------------------------------------------------------------------ public API
export const LINE_STYLES = Object.freeze({ city: cityLine, 'city-temporal': cityTemporalLine, assisted: assistedLine, peaches: peachesLine, plain: plainLine });
export const LINE_LIMITS = Object.freeze({ maxSeries: 6, maxPoints: 240, minWidth: 200 });
/** Styles that draw fewer series. */
const LINE_SERIES = { peaches: 1 };

function build(data, options = {}, env = {}) {
  const style = pickStyle(FN, options, LINE_STYLES, 'city');
  if (LINE_SERIES[style] && Array.isArray(data?.series) && data.series.length > LINE_SERIES[style]) fail(FN, `the "${style}" style draws one series (its value labels, call-outs and change marks describe a single line), got ${data.series.length}. Use style "city" or "assisted" to compare series`);
  const norm = seriesData(FN, data, LINE_LIMITS);
  const count = (role) => norm.series.filter((s) => s.role === role).length;
  if (count('primary') > 1) fail(FN, `data.series has ${count('primary')} series with role "primary"; only one line carries the markers and data labels — give the others role "series"`);
  if (count('series') > 3) fail(FN, `the "${style}" style draws at most 4 solid lines (1 primary + 3 series) and 2 benchmarks; got ${count('series') + count('primary')} solid lines`);
  if (count('benchmark') > 2) fail(FN, `at most 2 series may have role "benchmark", got ${count('benchmark')}`);
  return LINE_STYLES[style](norm, options, env);
}

/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderLineChart = (data, options) => build(data, options).html;
/** @returns {{update: Function, destroy: Function, finish: Function}} */
export const mountLineChart = (target, data, options) => mountChart('mountLineChart', build, target, data, options);

export const EXAMPLE_LINE = Object.freeze({
  data: {
    categories: [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024],
    series: [
      { name: 'North Quay', role: 'primary', values: [71.2, 72.8, 74.1, 69.5, 70.9, 73.6, 75.2, 76.4] },
      { name: 'Network average', role: 'benchmark', values: [70.1, 70.6, 71.9, 68.8, 69.7, 71.2, 72.5, 73.1] },
    ],
  },
  options: { style: 'city', title: 'On-time departures, North Quay versus the network average, 2017–2024', axis: 'smart', format: { decimals: 1, suffix: '' } },
});
