/**
 * Bar / column chart — renderBarChart(data, options) / mountBarChart(target, data, options).
 *
 * data    { categories: string[], series: [{ name, values: (number|null)[] }] } — one series.
 * styles  'city' + orientation 'vertical'    clustered column chart of the Executive Summary "Compare" view:
 *                                            columns grow from a reference line, value labels, grey ramp + highlight
 *         'city' + orientation 'horizontal'  ranking bar chart of the Ranking page: title, subtitle, dotted gridlines,
 *                                            thin bars with value labels, optional reference line
 *         'assisted'                         horizontal bars of the Assisted Report (assisted.mjs): name, bar, value; one bar accented
 *         'plain'                            bars and grouped bars (up to 3 series) in the neutral look of the other kits (plain.mjs)
 *         'peaches'                          share bars of the Peaches report (peaches.mjs): two series, each row splits 100 %
 */
import { barChartColor } from '../../fidelity/city-dashboard/city-data.mjs';
import { BAR_CHART, tickStep } from '../../fidelity/city-dashboard/city-report-native.mjs';
import { assistedBars } from './assisted.mjs';
import { peachesBars } from './peaches.mjs';
import { plainBars } from './plain.mjs';
import { esc, r2, fail, pickStyle, sizeOption, seriesData, numberFormat, describeSeries, srTable, shell, mountChart, approxTextWidth, truncate, highlightOption } from './core.mjs';
import { ticksBetween } from './scale.mjs';

const FN = 'renderBarChart';
/** Column chart of the port: visual 557.14 × 212.86, padding left 16 / right 20 (city-native.mjs renderColumnChart). */
export const CITY_COLUMN = Object.freeze({ ref: { width: 557.14, height: 212.86 }, left: 16, right: 20, top: 18, bottom: 34, barShare: 0.6, catBaseline: 18 });
const TONES = { '#0066CC': 'hl', '#4A5D66': 'r1', '#6A7E88': 'r2', '#A0B1BA': 'r3', '#C5D1D8': 'r4', '#F0F0F0': 'na' };

function reference(option) {
  if (option === undefined || option === null) return { value: 0, label: '', given: false };
  if (typeof option === 'number' && Number.isFinite(option)) return { value: option, label: '', given: true };
  if (typeof option !== 'object' || (option.value !== undefined && (typeof option.value !== 'number' || !Number.isFinite(option.value)))) fail(FN, `options.reference must be a number or { value, label }, got ${JSON.stringify(option)}`);
  return { value: option.value ?? 0, label: option.label === undefined ? '' : String(option.label), given: true };
}

function rowsOf(norm, o) {
  const s = norm.series[0];
  highlightOption(FN, o.highlight, norm.labels); // a name that no category has is refused
  let rows = norm.empty ? [] : norm.labels.map((label, i) => ({ label, value: s.values[i], i })).filter((row) => row.value !== null);
  if (o.sort === 'desc') rows = [...rows].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  else if (o.sort === 'asc') rows = [...rows].sort((a, b) => a.value - b.value || a.label.localeCompare(b.label));
  else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(FN, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  return rows;
}

/** Row labels are text; options.highlight may be the category as given, for example the number 2024. */
const isHighlight = (row, o) => o.highlight !== undefined && o.highlight !== null && row.label === String(o.highlight);

// ------------------------------------------------------------------ style: city, vertical (column chart)
function cityColumn(norm, o, env) {
  const K = CITY_COLUMN;
  const { width, height } = sizeOption(FN, o, env, K.ref, { width: 200, height: 140 });
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const title = o.title ?? 'Column chart';
  const table = o.table ? srTable(norm, fmt, title) : '';
  const rows = rowsOf(norm, o);
  const ref = reference(o.reference);
  const finish = (svg, points = []) => ({
    html: shell({ chart: 'bar', style: 'city', rootClass: 'cty', title, canvas: svg, table, env, interactive: points.length > 0, attrs: ` data-kc-orientation='vertical'${rows.length ? '' : " data-empty='true'"}` }),
    canvas: svg, width, height, points, hit: 'xy', hitRadius: 40,
  });
  if (!rows.length) {
    return finish(`<svg class='cty-cols' viewBox='0 0 ${width} ${r2(height)}' width='${width}' height='${r2(height)}' role='img' aria-label='${esc(title)}: no data'>` +
      `<text class='cty-cols__val' x='${r2(width / 2)}' y='${r2(height / 2)}'>${esc(o.emptyText ?? 'No data')}</text></svg>`);
  }
  const left = K.left; const right = width - K.right; const top = K.top; const bottom = height - K.bottom;
  const gaps = rows.map((row) => row.value - ref.value);
  const maxAbs = Math.max(...gaps.map((g) => Math.abs(g))) || 1;
  const up = gaps.some((g) => g > 0); const down = gaps.some((g) => g < 0);
  const baseline = o.baseline ?? 'auto';
  if (!['auto', 'center'].includes(baseline)) fail(FN, `options.baseline must be "auto" or "center", got ${JSON.stringify(baseline)}`);
  // The report's chart is a gap chart: the reference line sits in the middle. One-sided data moves it to the edge.
  // labelFit (default true) keeps the labels readable for any data: category names are shortened to their band
  // (every k-th one when the bands are narrow), value labels of negative columns clear the category row, the
  // reference label takes the free side of the line, a lone column is capped at 72 px. labelFit: false is the
  // port's layout unchanged (names unshortened, full-height scale) — pixel-identical to the report's chart.
  const fit = o.labelFit ?? true;
  if (typeof fit !== 'boolean') fail(FN, `options.labelFit must be true or false, got ${JSON.stringify(fit)}`);
  const clear = fit && down ? 10 : 0;
  let zero; let scale;
  if (baseline === 'center' || up === down) { zero = (top + bottom) / 2; scale = ((bottom - top) / 2 - clear) / maxAbs; }
  else if (up) { zero = bottom; scale = (bottom - top) / maxAbs; }
  else { zero = top; scale = (bottom - top - 12) / maxAbs; }
  const band = (right - left) / rows.length;
  const bar = fit ? Math.min(band * K.barShare, 72) : band * K.barShare;
  const step = Number.isFinite(o.rampStep) && o.rampStep > 0 ? o.rampStep : 2;
  const every = fit ? Math.max(1, Math.ceil(40 / band)) : 1;
  const chars = fit ? Math.max(3, Math.floor((band * every - 3) / 5.6)) : Infinity;
  const valueW = Math.max(...rows.map((row) => approxTextWidth(fmt(row.value), 10.67)));
  const hi = rows.reduce((a, b) => (b.value > a.value ? b : a));
  const lo = rows.reduce((a, b) => (b.value < a.value ? b : a));
  const labelled = (row) => o.labels !== false && (!fit || valueW <= band - 1 || row === hi || row === lo || isHighlight(row, o));
  // Reference label: above the line at the right end (port); below it when the last column rises above the line.
  const refBelow = fit && gaps[gaps.length - 1] > 0 && zero + 14 < bottom;
  const points = [];
  const svg = `<svg class='cty-cols' viewBox='0 0 ${width} ${r2(height)}' width='${width}' height='${r2(height)}' role='img' aria-label='${esc(title)}'><desc>${esc(o.description ?? describeSeries(norm, fmt))}</desc>` +
    `<line class='cty-cols__ref' x1='${left}' x2='${right}' y1='${r2(zero)}' y2='${r2(zero)}'/>` + (ref.label ? `<text class='cty-cols__reflabel' x='${right}' y='${r2(refBelow ? zero + 12 : zero - 4)}'>${esc(ref.label)}</text>` : '') +
    rows.map((row, k) => {
      const gap = gaps[k];
      const x = left + band * k + (band - bar) / 2;
      const h = Math.abs(gap) * scale;
      const y = gap >= 0 ? zero - h : zero;
      const selected = isHighlight(row, o);
      const fill = barChartColor(gap * 2 / step, selected);
      const name = truncate(row.label, chars);
      points.push({ index: row.i, x: x + bar / 2, y: y + h / 2, w: bar, h: Math.max(h, 0.5), title: row.label,
        rows: [{ name: norm.series[0].name, value: fmt(row.value), color: fill }, ...(ref.given && ref.label ? [{ name: ref.label, value: fmt(ref.value), color: '#252423' }] : [])] });
      return `<g class='cty-cols__bar'><rect data-kc-tone='${TONES[fill]}' x='${r2(x)}' y='${r2(y)}' width='${r2(bar)}' height='${r2(Math.max(h, 0.5))}' fill='${fill}' fill-opacity='0.54' stroke='${fill}'><title>${esc(row.label)}: ${esc(fmt(row.value))}</title></rect>` +
        (labelled(row) ? `<text class='cty-cols__val' x='${r2(x + bar / 2)}' y='${r2(gap >= 0 ? y - 4 : y + h + 11)}'>${esc(fmt(row.value))}</text>` : '') +
        (k % every ? '' : `<text class='cty-cols__cat' x='${r2(x + bar / 2)}' y='${r2(height - K.catBaseline)}'>${esc(name)}${name !== row.label ? `<title>${esc(row.label)}</title>` : ''}</text>`) + '</g>';
    }).join('') + '</svg>';
  return finish(svg, points);
}

// ------------------------------------------------------------------ style: city, horizontal (ranking bars)
function cityBars(norm, o, env) {
  const B = BAR_CHART;
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const title = o.title ?? '';
  const subtitle = o.subtitle ?? '';
  const name = title || norm.series[0]?.name || 'Bar chart';
  const table = o.table ? srTable(norm, fmt, name) : '';
  const rows = rowsOf(norm, o);
  const ref = reference(o.reference);
  const head = title || subtitle ? `<figcaption class='cty-bc__head'><span class='cty-bc__title'>${esc(title)}</span><span class='cty-bc__sub'>${esc(subtitle)}</span></figcaption>` : '';
  const defaultHeight = Math.max(96, (head ? 66 : 0) + rows.length * 27 + 12);
  const { width, height } = sizeOption(FN, o, env, { width: B.ref.width, height: defaultHeight }, { width: 140, height: 60 });
  const boxed = (figure, points = []) => {
    const canvas = `<div class='kc-box' style='height:${r2(height)}px'>${figure}</div>`;
    return { html: shell({ chart: 'bar', style: 'city', rootClass: 'cty', title: name, canvas, table, env, interactive: points.length > 0, attrs: ` data-kc-orientation='horizontal'${rows.length ? '' : " data-empty='true'"}` }), canvas, width, height, points };
  };
  if (!rows.length) return boxed(`<figure class='cty-bc' role='group' aria-label='${esc(name)}: no data'>${head}<p class='cty-bc__empty'>${esc(o.emptyText ?? 'No data')}</p></figure>`);
  // Category column: as wide as the longest name, at most half of the chart (categoryAxis maxMarginFactor 50).
  const longest = Math.max(...rows.map((row) => row.label.length));
  const cat = r2(longest * B.charWidth + 6);
  const valueLabel = Math.max(B.valueLabelWidth, Math.ceil(Math.max(...rows.map((row) => approxTextWidth(fmt(row.value), 10.67))) + 5));
  const max = Math.max(...rows.map((row) => row.value), ref.given ? ref.value : 0);
  // Value axis as in the port (about three ticks, top rounded up to a tick); no positive value → empty track.
  const step = max > 0 ? tickStep(max, 3) : 0;
  const top = step > 0 ? Math.ceil(max / step) * step || 1 : 1;
  const p = (v) => r2(Math.max(0, v) / top);
  const ticks = step > 0 ? ticksBetween(step, top, step) : [];
  const listLabel = o.listLabel ?? `${name}${ref.given && ref.label ? `; reference line: ${ref.label} ${fmt(ref.value)}` : ''}`;
  const figure = `<figure class='cty-bc'${ref.given ? " data-kc-ref='true'" : ''} style='--cat:min(50%, ${cat}px);--gap:${B.labelGap}px;--vl:${valueLabel}px;--inner:${B.innerPadding}'>${head}` +
    "<div class='cty-bc__plot'>" +
      ticks.map((v) => `<span class='cty-bc__grid' style='--p:${p(v)}' aria-hidden='true'></span>`).join('') +
      (ref.given ? `<span class='cty-bc__ref' style='--p:${p(ref.value)}' aria-hidden='true'></span>` : '') +
      `<ol class='cty-bc__rows' aria-label='${esc(listLabel)}'>` + rows.map((row, k) =>
        `<li class='cty-bc__row'${isHighlight(row, o) ? " data-selected='true'" : ''} data-kc-i='${k}'><span class='cty-bc__cat' title='${esc(row.label)}'>${esc(row.label)}</span>` +
        `<span class='cty-bc__track'><span class='cty-bc__bar' style='--p:${p(row.value)};--fill:${isHighlight(row, o) ? '#0066CC' : '#E0E0E0'}'></span>` +
        `<span class='cty-bc__val' style='--p:${p(row.value)}'>${esc(fmt(row.value))}</span></span></li>`).join('') +
      '</ol></div></figure>';
  const points = rows.map((row, k) => ({ index: row.i, el: `[data-kc-i='${k}']`, title: row.label,
    rows: [{ name: norm.series[0].name, value: fmt(row.value), color: isHighlight(row, o) ? 'var(--kc-highlight, #0066CC)' : 'var(--kc-bar, #E0E0E0)' }, ...(ref.given && ref.label ? [{ name: ref.label, value: fmt(ref.value), color: '#252423' }] : [])] }));
  return boxed(figure, points);
}

// ------------------------------------------------------------------ public API
const cityBar = (norm, o, env) => {
  const orientation = o.orientation ?? 'vertical';
  if (!['vertical', 'horizontal'].includes(orientation)) fail(FN, `options.orientation must be "vertical" or "horizontal", got ${JSON.stringify(orientation)}`);
  return orientation === 'vertical' ? cityColumn(norm, o, env) : cityBars(norm, o, env);
};
export const BAR_STYLES = { city: cityBar, assisted: assistedBars, peaches: peachesBars, plain: plainBars };
export const BAR_LIMITS = Object.freeze({ maxSeries: 1, maxPoints: 40 });
/** Series a style draws: one, except the share bars of "peaches" (two parts of each row) and the grouped bars of "plain". */
const BAR_SERIES = { peaches: 2, plain: 3 };

function build(data, options = {}, env = {}) {
  const style = pickStyle(FN, options, BAR_STYLES, 'city');
  const maxSeries = BAR_SERIES[style] ?? BAR_LIMITS.maxSeries;
  if (Array.isArray(data?.series) && data.series.length > maxSeries) fail(FN, maxSeries === 1 ? `data.series has ${data.series.length} series; the bar chart draws one. Use one chart per series (small multiples) or the line chart to compare series.`
    : `data.series has ${data.series.length} series; the "${style}" style draws ${maxSeries}${style === 'peaches' ? ' (the two parts of each row)' : ' side by side; the stacked chart takes 6 parts of a whole'}`);
  const norm = seriesData(FN, data, { ...BAR_LIMITS, maxSeries });
  return BAR_STYLES[style](norm, options, env);
}

export const renderBarChart = (data, options) => build(data, options).html;
export const mountBarChart = (target, data, options) => mountChart('mountBarChart', build, target, data, options);

export const EXAMPLE_BAR = Object.freeze({
  data: { categories: ['Harbour Loop', 'North Quay', 'Lighthouse Line', 'Island Hopper', 'Estuary Shuttle', 'Airport Link'], series: [{ name: 'Gap to target, kg CO2e', values: [12, -12, 55, 130, -104, -39] }] },
  options: { style: 'city', orientation: 'vertical', title: 'Emissions per crossing against the fleet target, by route', reference: { value: 0, label: 'Target' }, highlight: 'Harbour Loop', rampStep: 50, format: { decimals: 0, sign: true } },
});
