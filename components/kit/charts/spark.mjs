/**
 * Sparkline and delta pill — compact marks for cards and table cells.
 *
 * renderSparkline(data, options) / mountSparkline(target, data, options)
 *   data    { categories, series: [{ name, values }] } — the first series is drawn
 *   styles  'city'      the scorecard's 84 × 28 sparkline image: grey line, blue gradient area and
 *                       markers 'extremes' (low / peak bullets, "Overall Trend Sparkline") or
 *                       selected: <category> (one dot coloured by its change, "dimension card") + axisLabels
 *           'assisted'  the Assisted Report's KPI sparkline (assisted.mjs): accent line over a fading area, inline SVG
 * renderDeltaPill(data, options) / mountDeltaPill(target, data, options)
 *   data    { categories, series: [{ name, values }] } with options.at = category (default: the last one),
 *           or the scalar shape { value, previous } / { delta }
 *   styles  'city'      the scorecard's YoY pill: signed change, blue / red when highlighted, grey dash without a previous value
 *
 * Both City marks are SVG images (as the report's image columns): CSS cannot reach inside an <img>, so their
 * colours are options (options.colors), not custom properties.
 */
import { sparklineSvgFromRows } from '../../fidelity/city-trend-sparkline/city-trend-sparkline.mjs';
import { pillSvg, PILL_COLORS } from '../../fidelity/city-yoy-pill/city-yoy-pill.mjs';
import { svgDataUri, topnTies } from '../../fidelity/city-shared/city-shared.mjs';
import { assistedSpark } from './assisted.mjs';
import { plainPill, plainSpark } from './plain.mjs';
import { esc, r2, fail, pickStyle, seriesData, numberFormat, shell, mountChart } from './core.mjs';
import { plus } from './scale.mjs';

const SPARK = 'renderSparkline';
const PILL = 'renderDeltaPill';
const COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%/]+\))$/i;

function sizeStyle(o, fn, cssPrefix, def) {
  if (o.fluid) return ` style="--${cssPrefix}-width:100%;--${cssPrefix}-height:auto"`;
  for (const k of ['width', 'height']) if (o[k] !== undefined && (typeof o[k] !== 'number' || !Number.isFinite(o[k]) || o[k] <= 0)) fail(fn, `options.${k} must be a positive number of CSS pixels, got ${JSON.stringify(o[k])}`);
  if (o.width === undefined && o.height === undefined) return '';
  const w = o.width ?? (o.height * def.width) / def.height;
  const h = o.height ?? (o.width * def.height) / def.width;
  return ` style="--${cssPrefix}-width:${r2(w)}px;--${cssPrefix}-height:${r2(h)}px"`;
}
function colorsOption(fn, value, allowed) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object') fail(fn, `options.colors must be an object with ${allowed.join(', ')}, got ${JSON.stringify(value)}`);
  for (const [k, v] of Object.entries(value)) {
    if (!allowed.includes(k)) fail(fn, `options.colors.${k} is not a colour role of this chart; use ${allowed.join(', ')}`);
    for (const c of typeof v === 'object' && v ? Object.values(v) : [v]) if (typeof c !== 'string' || !COLOR.test(c)) fail(fn, `options.colors.${k} must be a CSS colour such as "#0066CC", got ${JSON.stringify(c)}`);
  }
  return value;
}
const placeholder = (o, def, label, text) => `<span class='kc-blank' role='img' aria-label='${esc(label)}' style='width:${r2(o.width ?? def.width)}px;height:${r2(o.height ?? def.height)}px'>${esc(text)}</span>`;

// ------------------------------------------------------------------ sparkline, style: city
function citySpark(norm, o, env) {
  const fmt = numberFormat(SPARK, o, { decimals: 1 });
  const def = { width: 76, height: 22 };
  const size = sizeStyle(o, SPARK, 'cts', def);
  const s = norm.series[0];
  const name = o.title ?? s?.name ?? 'Trend';
  const idx = norm.empty ? [] : s.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  const finish = (canvas, empty) => ({ html: shell({ chart: 'sparkline', style: 'city', title: name, canvas, env, attrs: (empty ? " data-empty='true'" : '') + (o.fluid ? " data-kc-fluid='true'" : '') }), canvas, width: 84, height: 28, points: [], responsive: false });
  if (!idx.length) return finish(placeholder(o, def, `${name}: no data`, '–'), true);
  const c = norm.categories;
  const numeric = c.every((v, i) => typeof v === 'number' && (i === 0 || v > c[i - 1]));
  const pos = (i) => (numeric ? c[i] : i);
  const first = pos(idx[0]); const span = pos(idx.at(-1)) - first;
  const t = (i) => (span === 0 ? 0 : (pos(i) - first) / span);
  const rows = idx.map((i, k) => ({ t: t(i), value: s.values[i], gap: k > 0 && idx[k - 1] !== i - 1 })); // a missing value breaks the line
  const colors = colorsOption(SPARK, o.colors, ['line', 'area', 'low', 'peak', 'good', 'bad']);
  let dot = null;
  let selected = -1;
  if (o.selected !== undefined && o.selected !== null) {
    selected = norm.categories.indexOf(o.selected);
    if (selected < 0) fail(SPARK, `options.selected ${JSON.stringify(o.selected)} is not one of data.categories`);
    if (s.values[selected] !== null) {
      // the dimension cards colour the dot by the change on the previous point (a missing previous value counts as 0)
      const diff = s.values[selected] - (s.values[selected - 1] ?? 0);
      const good = o.lowerIsBetter ? diff <= 0 : diff >= 0;
      dot = { index: idx.indexOf(selected), color: good ? colors.good ?? '#0066CC' : colors.bad ?? '#C75B5B', good, diff };
    }
  }
  const markers = o.markers ?? (dot ? 'selected' : 'extremes');
  if (!['extremes', 'selected', 'none'].includes(markers)) fail(SPARK, `options.markers must be "extremes", "selected" or "none", got ${JSON.stringify(markers)}`);
  const mid = idx[Math.floor(idx.length / 2)];
  const axis = o.axisLabels ? { first: norm.labels[idx[0]], mid: norm.labels[mid], last: norm.labels[idx.at(-1)], midT: t(mid) } : null;
  const animate = o.animate ?? (env?.mounted ? !env.reduce : false);
  const svg = sparklineSvgFromRows(rows, { gradId: typeof o.id === 'string' && /^[A-Za-z][\w.-]*$/.test(o.id) ? o.id : 'kcSpark', animate, bullets: markers === 'extremes', dot: markers === 'none' ? null : dot, axis, colors });
  const lo = idx.reduce((a, b) => (s.values[b] < s.values[a] ? b : a));
  const hi = idx.reduce((a, b) => (s.values[b] >= s.values[a] ? b : a));
  const label = o.description ?? (idx.length === 1 ? `${name}, ${norm.labels[idx[0]]}: ${fmt(s.values[idx[0]])}`
    : `${name}, ${norm.labels[idx[0]]}–${norm.labels[idx.at(-1)]}: ${fmt(s.values[idx[0]])} to ${fmt(s.values[idx.at(-1)])}, low ${fmt(s.values[lo])} (${norm.labels[lo]}), peak ${fmt(s.values[hi])} (${norm.labels[hi]})` +
      (dot ? `; ${norm.labels[selected]} ${fmt(s.values[selected])}${selected > 0 && s.values[selected - 1] !== null ? `, ${dot.diff >= 0 ? 'up' : 'down'} on ${norm.labels[selected - 1]} (${dot.good ? 'good' : 'bad'})` : ''}` : ''));
  return finish(`<img class="cts" src="${esc(svgDataUri(svg))}" alt="${esc(label)}" width="76" height="22" decoding="sync"${size}>`, false);
}

// ------------------------------------------------------------------ delta pill, style: city
function pillInput(data, o) {
  if (data && typeof data === 'object' && !Array.isArray(data) && ('categories' in data || 'series' in data)) {
    const norm = seriesData(PILL, data, { maxSeries: 1, maxPoints: 500 });
    if (norm.empty) return { empty: true, name: o.title ?? norm.series[0]?.name ?? 'Change' };
    const s = norm.series[0];
    const at = o.at === undefined ? norm.categories.length - 1 : norm.categories.indexOf(o.at);
    if (at < 0) fail(PILL, `options.at ${JSON.stringify(o.at)} is not one of data.categories`);
    const changes = s.values.map((v, i) => (i > 0 && v !== null && s.values[i - 1] !== null ? { i, change: plus(v, -s.values[i - 1]) } : null)).filter(Boolean);
    return { name: o.title ?? s.name, value: s.values[at], previous: at > 0 ? s.values[at - 1] : null, label: norm.labels[at], previousLabel: at > 0 ? norm.labels[at - 1] : null, at, changes, series: true };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(PILL, `data must be { categories, series } (with options.at) or { value, previous } or { delta }, got ${JSON.stringify(data)}`);
  for (const k of ['value', 'previous', 'delta']) if (data[k] !== undefined && data[k] !== null && (typeof data[k] !== 'number' || !Number.isFinite(data[k]))) fail(PILL, `data.${k} must be a finite number or null, got ${JSON.stringify(data[k])}`);
  if (data.delta !== undefined && data.delta !== null) return { name: o.title ?? 'Change', value: data.delta, previous: 0, delta: true, changes: [] };
  return { name: o.title ?? 'Change', value: data.value ?? null, previous: data.previous ?? null, changes: [] };
}

function cityPill(data, o, env) {
  const fmt = numberFormat(PILL, o, { decimals: 1, sign: true });
  const plain = numberFormat(PILL, o, { decimals: 1 });
  const def = { width: 76, height: 22 };
  const size = sizeStyle(o, PILL, 'cyp', def);
  const m = pillInput(data, o);
  const finish = (canvas, empty) => ({ html: shell({ chart: 'delta-pill', style: 'city', title: m.name, canvas, env, attrs: empty ? " data-empty='true'" : '' }), canvas, width: 90, height: 28, points: [], responsive: false });
  if (m.empty || m.value === null) return finish(placeholder(o, def, `${m.name}: no data`, ''), true);
  const highlight = o.highlight ?? (m.series ? 'top3' : 'sign');
  if (!['top3', 'sign', 'none'].includes(highlight)) fail(PILL, `options.highlight must be "top3" (the three largest rises and falls of the series), "sign" or "none", got ${JSON.stringify(highlight)}`);
  if (highlight === 'top3' && !m.series) fail(PILL, 'options.highlight "top3" needs the series shape { categories, series } — a single value has no ranking; use "sign"');
  const has = m.previous !== null;
  const change = has ? plus(m.value, -m.previous) : null;
  let state = 'none';
  if (has) {
    const lower = !!o.lowerIsBetter;
    if (highlight === 'top3') {
      // the measure's intent (SOURCE.md N1): the three largest rises are good, the three largest falls bad; inverted when lower is better
      const ups = m.changes.filter((c) => c.change > 0);
      const downs = m.changes.filter((c) => c.change < 0);
      const good = lower ? topnTies(downs, 3, (c) => c.change, 'ASC') : topnTies(ups, 3, (c) => c.change, 'DESC');
      const bad = lower ? topnTies(ups, 3, (c) => c.change, 'DESC') : topnTies(downs, 3, (c) => c.change, 'ASC');
      state = good.some((c) => c.i === m.at) ? 'good' : bad.some((c) => c.i === m.at) ? 'bad' : 'neutral';
    } else if (highlight === 'sign') state = change === 0 ? 'neutral' : (change > 0) !== lower ? 'good' : 'bad';
    else state = 'neutral';
  }
  const colors = { ...PILL_COLORS, ...colorsOption(PILL, o.colors, ['none', 'good', 'bad', 'neutral']) };
  const text = has ? fmt(change) : '—';
  const tone = state === 'good' ? (highlight === 'top3' ? ', among the three best changes' : ', better') : state === 'bad' ? (highlight === 'top3' ? ', among the three worst changes' : ', worse') : '';
  const label = o.description ?? (!has ? `${m.label ?? m.name}: no previous value`
    : m.series ? `${m.label}: ${text} vs ${m.previousLabel}${tone}`
      : m.delta ? `${m.name}: ${text}${tone}` : `${m.name}: ${text} (${plain(m.previous)} to ${plain(m.value)})${tone}`);
  return finish(`<img class="cyp" src="${esc(svgDataUri(pillSvg(text, state, colors)))}" alt="${esc(label)}" width="76" height="22" decoding="sync"${size}>`, false);
}

// ------------------------------------------------------------------ public API
export const SPARKLINE_STYLES = { city: citySpark, assisted: assistedSpark, plain: plainSpark };
export const SPARKLINE_LIMITS = Object.freeze({ maxSeries: 1, maxPoints: 500 });
export const DELTA_PILL_STYLES = { city: cityPill, plain: (data, o, env) => plainPill(pillInput(data, o), o, env) };

function buildSpark(data, options = {}, env = {}) {
  const style = pickStyle(SPARK, options, SPARKLINE_STYLES, 'city');
  if (Array.isArray(data?.series) && data.series.length > 1) fail(SPARK, `data.series has ${data.series.length} series; a sparkline draws one`);
  return SPARKLINE_STYLES[style](seriesData(SPARK, data, SPARKLINE_LIMITS), options, env);
}
function buildPill(data, options = {}, env = {}) {
  const style = pickStyle(PILL, options, DELTA_PILL_STYLES, 'city');
  return DELTA_PILL_STYLES[style](data, options, env);
}

export const renderSparkline = (data, options) => buildSpark(data, options).html;
/** Plays the style's entrance motion unless reduced motion is on. */
export const mountSparkline = (target, data, options) => mountChart('mountSparkline', buildSpark, target, data, options);
export const renderDeltaPill = (data, options) => buildPill(data, options).html;
export const mountDeltaPill = (target, data, options) => mountChart('mountDeltaPill', buildPill, target, data, options);

export const EXAMPLE_SPARKLINE = Object.freeze({
  data: { categories: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8'], series: [{ name: 'Weekly ridership, thousand trips', values: [41, 43, 42, 46, 49, 52, 51, 55] }] },
  options: { style: 'city' },
});
export const EXAMPLE_DELTA_PILL = Object.freeze({
  data: { categories: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], series: [{ name: 'On-time departures, %', values: [91.2, 89.8, 92.4, 93.1, 94.0, 90.6] }] },
  options: { style: 'city', at: 'Mar', highlight: 'top3' },
});
