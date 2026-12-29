/**
 * Bullet chart — renderBulletChart(data, options) / mountBulletChart(target, data, options).
 *
 * data    { categories, series: [{ name, values }, { name, values, role: 'benchmark' }?] } — a value per row and, as a
 *         second series, the target of the row (a cross line). All rows share one scale that starts at zero.
 * options ranges: up to three ascending limits that divide the scale into bands (for example [60, 80] for poor, fair,
 *         good), rangeLabels: one name per band, axis: { min, max } to fix the ends, legend
 */
import { fail, pickStyle, sizeOption, seriesData, numberFormat, srTable, mountChart, r2 } from './core.mjs';
import { niceAxis, drawable, plus } from './scale.mjs';
import { SLOTS, colorOf, markStyle, mark, box, bandTextures, bandTexture, flag, needHeight, wordsOption, ruler, fitText, label, axisLabels, legend, swatch, grid, spacedAxis, overhang, drawing } from './marks.mjs';

const FN = 'renderBulletChart';
export const BULLET_LIMITS = Object.freeze({ maxSeries: 2, maxPoints: 30, maxRanges: 3 });
const WORDS = Object.freeze({ gap: 'Difference' });
const BANDS = ['#C5D1D8', '#DAE2E6', '#EAEFF1', '#F6F8F9'];
const bandSlot = (k, n) => (n === 2 ? [0, 2][k] : k);
const bandColor = (k, n) => `var(--kc-band-${bandSlot(k, n) + 1}, ${BANDS[bandSlot(k, n)]})`;
/** A band with its colour and, over it, its texture: with options.patterns and in forced colours. The last band has none. */
const bandMark = (id, k, n, d) => `<path class='kcx__band' data-kc-band='${k}' d='${d}' style='fill:${bandColor(k, n)}'/>${k < n - 1 ? bandTexture(id, bandSlot(k, n), d) : ''}`;

function rangesOption(o) {
  const list = o.ranges ?? [];
  if (!Array.isArray(list) || list.length > BULLET_LIMITS.maxRanges || list.some((v, i) => typeof v !== 'number' || !Number.isFinite(v) || !drawable(v) || (i && v <= list[i - 1]))) fail(FN, `options.ranges must be up to ${BULLET_LIMITS.maxRanges} ascending numbers such as [60, 80], got ${JSON.stringify(o.ranges)}`);
  const names = o.rangeLabels;
  if (names !== undefined && (!Array.isArray(names) || names.length !== list.length + 1 || names.some((s) => typeof s !== 'string' || !s.trim()))) fail(FN, `options.rangeLabels must name the ${list.length + 1} bands that options.ranges makes, got ${JSON.stringify(names)}`);
  return { limits: list, names: list.length ? names : undefined };
}

function city(norm, o, env) {
  const s = norm.series.find((q) => q.role === 'primary') ?? norm.series[0];
  const target = norm.series.find((q) => q !== s) ?? null;
  const title = o.title ?? s?.name ?? 'Bullet chart';
  const words = wordsOption(FN, o.words, WORDS);
  const ranges = rangesOption(o);
  const width = ruler(FN, o, env);
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const signed = numberFormat(FN, typeof o.format === 'function' ? o : { ...o, format: { ...o.format, sign: true } }, { decimals: 1 });
  const n = norm.labels.length;
  const W = sizeOption(FN, o, env, { width: 557, height: 200 }, { width: 200, height: 60 }).width;
  const empty = norm.empty;
  const all = empty ? [0] : [...norm.series.flatMap((q) => q.values).filter((v) => v !== null), ...ranges.limits];
  const lo = Math.min(...all); const hi = Math.max(...all);
  const fixed = o.axis ?? {};
  if (typeof fixed !== 'object' || Array.isArray(fixed)) fail(FN, `options.axis must be { min, max }, got ${JSON.stringify(o.axis)}`);
  for (const k of ['min', 'max']) if (fixed[k] !== undefined && (typeof fixed[k] !== 'number' || !Number.isFinite(fixed[k]) || !drawable(fixed[k]))) fail(FN, `options.axis.${k} must be a finite number, got ${JSON.stringify(fixed[k])}`);
  if (fixed.min > Math.min(0, lo) || fixed.max < Math.max(0, hi)) fail(FN, `options.axis must hold zero and all values, targets and ranges (${Math.min(0, lo)} to ${Math.max(0, hi)}), got ${JSON.stringify(fixed)}: a bar that does not start at zero has the wrong length`);
  if (fixed.min !== undefined && fixed.min === fixed.max) fail(FN, `options.axis.min and max are both ${fixed.min}`);

  // names stand left of the bars, or above them where they would take more than a third of the width
  const values = empty ? [] : s.values.map((v) => (v === null ? '–' : fmt(v)));
  const valueWidth = Math.max(0, ...values.map(width));
  const longest = Math.max(0, ...norm.labels.map(width));
  const above = longest + 10 > W * 0.34;
  const limitText = ranges.limits.length ? axisLabels(FN, o, ranges.limits) : [];
  const bands = limitText.length ? [...limitText.map((l, k) => (k ? `${limitText[k - 1]} – ${l}` : `< ${l}`)), `≥ ${limitText.at(-1)}`] : [];
  const items = (id) => (empty || !flag(FN, 'legend', o.legend, true) ? [] : [
    { name: s.name, key: swatch(id, SLOTS[0]) },
    ...(target ? [{ name: target.name, w: 4, key: (x, y) => `<path class='kcx__target' d='M${r2(x + 2)} ${y - 6}v12'/>` }] : []),
    ...bands.map((b, k) => ({ name: ranges.names ? `${ranges.names[k]} (${b})` : b, key: (x, y) => bandMark(id, k, bands.length, box(x, y - 5, 10, 10)) }))]);
  const legendHeight = legend(items(''), { width: W, text: width }).height;
  const rowHeight = above ? 42 : 30;
  const H = sizeOption(FN, o, env, { width: W, height: legendHeight + n * rowHeight + 24 }, { width: 200, height: 60 }).height;
  const y0 = legendHeight; const y1 = H - 20;
  const nameRoom = above ? 1 : longest + 10;
  const beside = W - nameRoom - valueWidth - 8 >= W * 0.3; // values that would leave the bars no room are left to the tooltip and the text alternative
  const plot = (texts) => { const over = overhang(texts, width); return [Math.max(nameRoom, over[0]), W - Math.max(beside ? valueWidth + 8 : 0, over[1])]; };
  const { axis, ticks } = empty ? { axis: null, ticks: [] } : spacedAxis(Math.max(2, Math.min(5, Math.floor((W - nameRoom - valueWidth - 8) / 70))), (count) => niceAxis(lo, hi, { min: fixed.min, max: fixed.max, count }), (list) => axisLabels(FN, o, list), plot, width);
  const [x0, x1] = plot(ticks);
  const at = (v) => x0 + ((v - axis.min) / (axis.max - axis.min)) * (x1 - x0);
  const pitch = (y1 - y0) / Math.max(1, n);
  const high = Math.min(18, pitch - (above ? 20 : 6));
  if (!empty) needHeight(FN, H, legendHeight + n * (above ? 26 : 12) + 20, `${n} rows`);
  const middle = (k) => y0 + pitch * (k + 0.5) + (above ? 7 : 0);

  const points = [];
  if (!empty) norm.labels.forEach((name, k) => {
    const v = s.values[k]; const t = target ? target.values[k] : null;
    if (v === null && t === null) return;
    const ends = [at(0), v === null ? at(0) : at(v), t === null ? at(0) : at(t)];
    const a = Math.min(...ends); const b = Math.max(...ends);
    points.push({ index: k, x: (a + b) / 2, y: middle(k), w: b - a, h: high, title: name, rows: [{ name: s.name, value: v === null ? '–' : fmt(v), color: colorOf(SLOTS[0]) },
      ...(target ? [{ name: target.name, value: t === null ? '–' : fmt(t), color: 'var(--kc-reference, #252423)' }] : []), ...(v !== null && t !== null ? [{ name: words.gap, value: signed(plus(v, -t)), color: 'transparent' }] : [])] });
  });
  const body = (id) => {
    let out = bandTextures(id, bands.slice(0, -1).map((_, k) => bandSlot(k, bands.length))) + legend(items(id), { width: W, text: width }).svg;
    // names above the bars: the gridlines and the zero line stop at each name
    const spans = above ? norm.labels.map((_, k) => [middle(k) - high / 2 - 1, middle(k) + high / 2 + 1]) : [[y0, y1]];
    out += grid(axis, ticks, { at, vertical: false, spans, labelAt: y1 + 11 });
    const limits = [axis.min, ...ranges.limits.filter((v) => v > axis.min && v < axis.max), axis.max];
    const from = ranges.limits.filter((v) => v <= axis.min).length; // bands that end below the scale are not drawn
    norm.labels.forEach((name, k) => {
      const y = middle(k); const v = s.values[k]; const t = target ? target.values[k] : null;
      if (bands.length) for (let b = 0; b < limits.length - 1; b++) out += bandMark(id, from + b, bands.length, box(at(limits[b]), y - high / 2, at(limits[b + 1]) - at(limits[b]), high));
      if (v !== null) out += `<g${markStyle(SLOTS[0])}>${mark(id, SLOTS[0], box(Math.min(at(0), at(v)), y - high * 0.22, Math.max(Math.abs(at(v) - at(0)), 1), high * 0.44))}</g>`;
      if (t !== null) out += `<path class='kcx__target' d='M${r2(at(t))} ${r2(y - high * 0.42)}v${r2(high * 0.84)}'/>`;
      out += above ? label(1, y - high / 2 - 8, fitText(name, W - 4, width), { cls: 'kcx__cat', full: name }) : label(x0 - 10, y, name, { cls: 'kcx__cat', anchor: 'end' });
      if (beside) out += label(W, y, values[k], { cls: 'kcx__val', anchor: 'end' });
    });
    return out + `<path class='kcx__zero' d='${spans.map(([a, b]) => `M${r2(at(0))} ${r2(a)}V${r2(b)}`).join('')}'/>`;
  };
  // text alternative: value, target and whether the value is above or below it, with the band it falls into
  const band = (v) => (bands.length ? `, ${ranges.names?.[ranges.limits.filter((l) => v >= l).length] ?? bands[ranges.limits.filter((l) => v >= l).length]}` : '');
  const desc = empty ? '' : norm.labels.map((name, k) => { const v = s.values[k]; const t = target ? target.values[k] : null; return `${name}: ${v === null ? 'no data' : fmt(v) + band(v)}${t === null ? '' : `, ${target.name} ${fmt(t)}${v === null ? '' : ` (${signed(plus(v, -t))})`}`}`; }).join('; ') + '.';
  return drawing({ fn: FN, chart: 'bullet', title, W, H: empty && !o.height ? 120 : H, o, env, points, empty, body, desc, seed: [norm.categories, norm.series, ranges], table: o.table ? srTable(norm, fmt, title) : '' });
}

/** One drawing, two looks: "plain" takes its colours, type and text sizes from plain-css.mjs. */
export const BULLET_STYLES = { city, plain: city };
function build(data, options, env = {}) {
  const o = options ?? {};
  const style = pickStyle(FN, o, BULLET_STYLES, 'city');
  if (Array.isArray(data?.series) && data.series.length > 2) fail(FN, `data.series has ${data.series.length} series; a bullet chart draws one value and one target per row`);
  const norm = seriesData(FN, data, BULLET_LIMITS);
  if (norm.series.filter((s) => s.role === 'primary').length > 1) fail(FN, 'data.series has two series with role "primary"; the target takes role "benchmark"');
  return BULLET_STYLES[style](norm, o, env);
}
/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderBulletChart = (data, options) => build(data, options).html;
export const mountBulletChart = (target, data, options) => mountChart('mountBulletChart', build, target, data, options);

export const EXAMPLE_BULLET = Object.freeze({
  data: { categories: ['Harbour Loop', 'North Quay', 'Lighthouse Line', 'Island Hopper'], series: [{ name: 'On-time departures, %', values: [91.5, 88.2, 84.7, 79.3] }, { name: 'Contract target', role: 'benchmark', values: [90, 90, 85, 85] }] },
  options: { style: 'city', title: 'On-time departures against the contract target, by route', ranges: [80, 90], rangeLabels: ['Poor', 'Fair', 'Good'], axis: { max: 100 } },
});
