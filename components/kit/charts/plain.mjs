/**
 * Style "plain": the neutral look of the other kits (Inter, one accent, light and dark) for any page. Line and area chart, bars and grouped
 * bars, sparkline and delta pill are drawn here; the kit's own chart types take the same style through marks.mjs. Original code.
 */
import { esc, r2, fail, sizeOption, numberFormat, describeSeries, srTable, shell, oneOf, highlightOption } from './core.mjs';
import { drawable, niceAxis } from './scale.mjs';
import { SLOTS, colorOf, markStyle, textures, flag, needHeight, ruler, fitText, label, axisLabels, legend, swatch, mark, grid, overhang, bandLabels, drawing } from './marks.mjs';
import { PLAIN_CSS } from './plain-css.mjs';

const LINE = 'renderLineChart'; const BAR = 'renderBarChart';
const BENCHMARK = { role: 'benchmark', color: '#7D8898', texture: 'dash' };
const QUIET = { role: 'quiet', color: '#B3BDCA', texture: 'quiet' };
const themeOf = (fn, o) => oneOf(fn, 'theme', o.theme, ['light', 'dark', 'auto'], 'light');

/** options.reference: a number or { value, label }: a dashed line that is not a series. */
function referenceOption(fn, v) {
  if (v === undefined || v === null || v === false) return null;
  const r = typeof v === 'object' ? v : { value: v };
  if (typeof r.value !== 'number' || !Number.isFinite(r.value) || !drawable(r.value)) fail(fn, `options.reference must be a number or { value, label }, got ${JSON.stringify(v)}`);
  return { value: r.value, label: r.label === undefined ? '' : String(r.label) };
}

/** options.axis: 'nice' (round ends around the values), 'zero' (nice, with 0 on it) or { min, max }. */
function axisOption(fn, option, values, zero, count) {
  const lo = Math.min(...values); const hi = Math.max(...values);
  if (option === undefined || option === null || option === 'nice' || option === 'zero') return niceAxis(lo, hi, { count, zero: zero || option === 'zero' });
  if (typeof option !== 'object' || Array.isArray(option)) fail(fn, `options.axis must be "nice", "zero" or { min, max }, got ${JSON.stringify(option)}`);
  const fixed = {};
  for (const k of ['min', 'max']) {
    if (option[k] === undefined || option[k] === null) continue;
    if (typeof option[k] !== 'number' || !Number.isFinite(option[k]) || !drawable(option[k])) fail(fn, `options.axis.${k} must be a finite number, got ${JSON.stringify(option[k])}`);
    fixed[k] = option[k];
  }
  if (fixed.min > lo || fixed.max < hi) fail(fn, `options.axis cuts the data off: the values run from ${lo} to ${hi}`);
  return niceAxis(lo, hi, { count, zero, ...fixed });
}

/** Places on the time or number line when every category is a rising number or ISO date, else evenly spaced: 0 to 1. */
function places(categories) {
  const n = categories.length; const even = categories.map((_, i) => (n > 1 ? i / (n - 1) : 0.5));
  const at = categories.map((c) => (typeof c === 'number' ? c : /^\d{4}-\d{2}-\d{2}$/.test(c) ? Date.parse(c) : NaN));
  if (n < 3 || !at.every((v, i) => Number.isFinite(v) && (i === 0 || v > at[i - 1]))) return even;
  return at.map((v) => (v - at[0]) / (at[n - 1] - at[0]));
}

// ------------------------------------------------------------------ line and area
export function plainLine(norm, o, env) {
  const title = o.title ?? (norm.empty ? 'Line chart' : norm.series.map((s) => s.name).join(', '));
  const fmt = numberFormat(LINE, o, { decimals: 1 }); const width = ruler(LINE, o, env);
  const reference = referenceOption(LINE, o.reference); const labels = oneOf(LINE, 'labels', o.labels, ['last', 'all', 'none'], 'last');
  const area = flag(LINE, 'area', o.area, false); const n = norm.labels.length;
  const solid = norm.series.filter((s) => s.role !== 'benchmark');
  if (area && solid.length > 1) fail(LINE, `options.area fills one line; the data has ${solid.length}. Areas over one another hide each other: use a stacked chart or plain lines`);
  const slot = norm.series.map((s) => (s.role === 'benchmark' ? BENCHMARK : SLOTS[solid.indexOf(s)]));
  const { width: W, height: H } = sizeOption(LINE, o, env, { width: 560, height: 260 }, { width: 200, height: 120 });
  const all = norm.series.flatMap((s) => s.values.filter((v) => v !== null)).concat(reference ? [reference.value] : []);
  const axis = norm.empty ? null : axisOption(LINE, o.axis, all, area, Math.max(2, Math.min(5, Math.floor(H / 45))));
  const ticks = norm.empty ? [] : axisLabels(LINE, o, axis.ticks); const tickWidth = Math.max(0, ...ticks.map(width));

  // Names stand at the ends of the lines while there is room for them; otherwise a legend over the chart carries them.
  const span = axis ? axis.max - axis.min || 1 : 1; const y1 = H - (labels === 'all' ? 40 : 24);
  const ends = norm.series.map((s, k) => ({ k, v: s.values[n - 1] ?? null, name: s.name, text: s.values[n - 1] === null || s.values[n - 1] === undefined ? '' : fmt(s.values[n - 1]) }));
  const spread = (top) => { // y of each end label, moved apart to 15 px; null when one would stand more than 14 px from its line
    const list = ends.filter((e) => e.v !== null).map((e) => ({ ...e, want: y1 - ((e.v - axis.min) / span) * (y1 - top) })).sort((a, b) => a.want - b.want);
    list.forEach((e, i) => { e.y = i ? Math.max(e.want, list[i - 1].y + 15) : e.want; });
    const over = list.length ? Math.max(0, list.at(-1).y - y1) : 0; for (let i = list.length - 1, floor = Infinity; i >= 0; i--) { list[i].y = Math.min(list[i].y, floor, i === list.length - 1 ? list[i].y - over : Infinity); floor = list[i].y - 15; }
    return list.every((e) => Math.abs(e.y - e.want) <= 14 && e.y >= 4) ? list : null;
  };
  const many = norm.series.length > 1; const endWidth = (e, named) => width(e.text) * 1.06 + (named ? width(e.name) + 6 : 0);
  let named = false; let at = null;
  if (!norm.empty && many && labels !== 'none' && o.legend !== true && ends.every((e) => e.v !== null) && Math.max(...ends.map((e) => endWidth(e, true))) <= W * 0.32) { at = spread(10); named = at !== null; }
  const items = (id) => (many && !named && flag(LINE, 'legend', o.legend, true) ? norm.series.map((s, k) => ({ name: s.name, w: 16, key: (x, y) => `<g${markStyle(slot[k])}><path class='kcp-line'${slot[k] === BENCHMARK ? " data-dash=''" : ''} d='M${r2(x)} ${r2(y)}h16'/></g>` })) : []);
  const legendHeight = legend(items(''), { width: W, text: width }).height; const y0 = legendHeight + (labels === 'all' ? 20 : 10);
  if (!norm.empty) needHeight(LINE, H, y0 + 60, 'the legend and the lines');
  if (!norm.empty && !named && labels !== 'none') at = spread(y0);
  const x0 = tickWidth + 10; const right = at && at.length ? Math.max(...at.map((e) => endWidth(e, named))) + 10 : 6;
  const last = n ? width(norm.labels[n - 1]) / 2 : 0; const x1 = W - Math.max(right, Math.min(last, 24));
  const t = places(norm.categories); const X = (i) => x0 + t[i] * (x1 - x0); const Y = (v) => y1 - ((v - axis.min) / span) * (y1 - y0);

  // Category labels: every k-th, so that none touches the next; the last one always.
  const shown = []; if (n) { const w = norm.labels.map((l) => Math.min(width(l), 120)); let every = 1; const clear = (list) => list.every((i, k) => !k || X(i) - X(list[k - 1]) >= (w[i] + w[list[k - 1]]) / 2 + 10); const pick = () => { const list = []; for (let i = n - 1; i >= 0; i -= every) list.unshift(i); return list; }; while (every < n && !clear(pick())) every += 1; shown.push(...pick()); }

  const body = () => {
    let s = legend(items(''), { width: W, text: width }).svg + grid(axis, ticks, { at: Y, vertical: true, from: x0, to: x1, labelAt: x0 - 8 });
    if (axis.min < 0 && axis.max > 0) s += `<path class='kcx__zero' d='M${r2(x0)} ${r2(Y(0))}H${r2(x1)}'/>`;
    for (const i of shown) { const w = width(norm.labels[i]); const edge = X(i) + w / 2 > W ? 'end' : X(i) - w / 2 < 0 ? 'start' : 'middle'; s += label(edge === 'end' ? W : edge === 'start' ? 0 : X(i), H - 9, fitText(norm.labels[i], 120, width), { anchor: edge, full: norm.labels[i] }); }
    if (reference) s += `<path class='kcp-ref' d='M${r2(x0)} ${r2(Y(reference.value))}H${r2(x1)}'/>${reference.label ? label(x0 + 2, Y(reference.value) - 8, reference.label) : ''}`;
    [...norm.series.keys()].sort((a, b) => (slot[b] === BENCHMARK) - (slot[a] === BENCHMARK) || b - a).forEach((k) => {
      const v = norm.series[k].values; const runs = []; v.forEach((y, i) => { if (y === null) return; if (i && v[i - 1] !== null) runs.at(-1).push(i); else runs.push([i]); });
      const line = (run) => run.map((i, j) => `${j ? 'L' : 'M'}${r2(X(i))} ${r2(Y(v[i]))}`).join(''); const floor = Y(Math.min(Math.max(0, axis.min), axis.max));
      const long = runs.filter((r) => r.length > 1); let g = '';
      if (area && slot[k] !== BENCHMARK) g += long.map((r) => `<path class='kcp-area' d='${line(r)}V${r2(floor)}H${r2(X(r[0]))}z'/>`).join('');
      if (long.length) g += `<path class='kcp-line'${slot[k] === BENCHMARK ? " data-dash=''" : ''} d='${long.map(line).join('')}'/>`;
      const dots = new Set(runs.filter((r) => r.length === 1).map((r) => r[0])); if (labels === 'all' && k === norm.series.indexOf(solid[0])) v.forEach((y, i) => y !== null && dots.add(i)); if (labels !== 'none' && v[n - 1] !== null) dots.add(n - 1);
      g += [...dots].map((i) => `<circle class='kcm kcm-dot' cx='${r2(X(i))}' cy='${r2(Y(v[i]))}' r='4'/>`).join('');
      s += `<g${markStyle(slot[k])}>${g}</g>`;
    });
    if (labels === 'all' && solid[0]) { let free = -Infinity; solid[0].values.forEach((v, i) => { if (v === null || (at && i === n - 1)) return; const w = width(fmt(v)) / 2; const near = [solid[0].values[i - 1] ?? null, solid[0].values[i + 1] ?? null]; const low = near.some((q) => q !== null) && near.every((q) => q === null || q >= v); // in a valley under the point, on a slope beside the line
      const x = X(i) + (low || near.includes(null) || (near[0] <= v && near[1] <= v) ? 0 : near[0] > v ? w + 3 : -w - 3); if (x - w < free + 4) return; free = x + w; s += label(x, Y(v) + (low ? 13 : -12), fmt(v), { cls: 'kcx__val', anchor: 'middle' }); }); }
    for (const e of at ?? []) s += `<text class='kcx__val' x='${r2(x1 + 9)}' y='${r2(e.y)}'><tspan class='kcx__strong'>${esc(e.text)}</tspan>${named ? ` ${esc(e.name)}` : ''}</text>`;
    return s;
  };
  const points = norm.empty ? [] : norm.labels.map((c, i) => { const v = norm.series.map((s) => s.values[i]).find((x) => x !== null); return v === undefined ? null : { index: i, x: X(i), y: Y(v), title: c, rows: norm.series.map((s, k) => ({ name: s.name, value: s.values[i] === null ? '–' : fmt(s.values[i]), color: colorOf(slot[k]), dashed: slot[k] === BENCHMARK })) }; }).filter(Boolean);
  return drawing({ fn: LINE, chart: 'line', title, W, H, o: { ...o, patterns: undefined }, env, points, empty: norm.empty, body, seed: [norm.categories, norm.series], desc: describeSeries(norm, fmt) + (reference ? ` ${reference.label || 'Reference'}: ${fmt(reference.value)}.` : ''), table: o.table ? srTable(norm, fmt, title) : '', extra: { hit: 'x' } });
}

// ------------------------------------------------------------------ bars
/** A bar from a to b along the value axis, 4 px round at b, where the value is; square where it stands on the zero line. */
function bar(vertical, a, b, cross, thick) {
  const s = Math.sign(b - a); const r = Math.min(4, thick / 2, Math.abs(b - a)); const P = (al, cr) => (vertical ? `${r2(cr)} ${r2(al)}` : `${r2(al)} ${r2(cr)}`);
  return `M${P(a, cross)}L${P(b - s * r, cross)}Q${P(b, cross)} ${P(b, cross + r)}L${P(b, cross + thick - r)}Q${P(b, cross + thick)} ${P(b - s * r, cross + thick)}L${P(a, cross + thick)}z`;
}

export function plainBars(norm, o, env) {
  const title = o.title ?? (norm.empty ? 'Bar chart' : norm.series.map((s) => s.name).join(', '));
  const fmt = numberFormat(BAR, o, { decimals: 1 }); const width = ruler(BAR, o, env); const reference = referenceOption(BAR, o.reference);
  const wanted = oneOf(BAR, 'orientation', o.orientation, ['auto', 'vertical', 'horizontal'], 'auto'); const highlight = highlightOption(BAR, o.highlight, norm.labels); const m = Math.max(1, norm.series.length);
  if (highlight !== null && m > 1) fail(BAR, 'options.highlight needs one series: with several the colours name the series');
  let rows = norm.labels.map((name, i) => ({ name, i, values: norm.series.map((s) => s.values[i]) }));
  if (o.sort === 'desc' || o.sort === 'asc') rows = [...rows].sort((a, b) => (a.values[0] === null) - (b.values[0] === null) || (o.sort === 'asc' ? 1 : -1) * (a.values[0] - b.values[0]));
  else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(BAR, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  const n = rows.length; const probe = sizeOption(BAR, o, env, { width: 560, height: 240 }, { width: 200, height: 100 }).width;
  const vertical = wanted === 'vertical' || (wanted === 'auto' && n <= 14 && bandLabels(norm.labels, (probe - 12) / Math.max(1, n), width).fits);
  const slot = (r, k) => (m > 1 ? SLOTS[k] : highlight !== null && r.name !== highlight ? QUIET : SLOTS[0]);
  const items = (id) => (m > 1 && flag(BAR, 'legend', o.legend, true) ? norm.series.map((s, k) => ({ name: s.name, key: swatch(id, SLOTS[k]) })) : []);
  const legendHeight = legend(items(''), { width: probe, text: width }).height; const step = m === 1 ? 30 : m * 17 + 12; const over = !vertical && reference?.label ? 16 : 0; // the name of the reference line stands over the bars
  const { width: W, height: H } = sizeOption(BAR, o, env, { width: 560, height: vertical ? 240 : legendHeight + n * step + 8 + over }, { width: 200, height: 60 });
  if (!norm.empty) needHeight(BAR, H, legendHeight + (vertical ? 90 : 10 + n * m * 8), vertical ? 'the legend and the columns' : `the legend and ${n} rows of bars`);
  const values = rows.flatMap((r) => r.values).filter((v) => v !== null).concat(reference ? [reference.value] : []);
  const names = (band) => bandLabels(rows.map((r) => r.name), band, width);

  // A value at every bar replaces the axis; where the values do not fit, or are not wanted, the axis comes back.
  const thickOf = (band) => Math.min((band * (m === 1 ? 0.62 : 0.78) - (m - 1) * 2) / m, vertical ? 56 / Math.sqrt(m) : 20);
  const widest = Math.max(0, ...rows.flatMap((r) => r.values).map((v) => (v === null ? 8 : width(fmt(v)))));
  const wantLabels = flag(BAR, 'labels', o.labels, true); const roughBand = vertical ? (W - 4) / Math.max(1, n) : (H - legendHeight - 8 - over) / Math.max(1, n);
  const labels = wantLabels && (vertical ? widest <= (m === 1 ? roughBand - 4 : thickOf(roughBand) + 2) : thickOf(roughBand) >= 9);
  const axis = norm.empty ? null : axisOption(BAR, o.axis, values, true, vertical ? Math.max(2, Math.min(5, Math.floor(H / 45))) : 4); const ticks = labels || norm.empty ? [] : axisLabels(BAR, o, axis.ticks); const tickWidth = Math.max(0, ...ticks.map(width)); const side = overhang(ticks, width);
  const lo = norm.empty ? 0 : labels ? Math.min(0, ...values, o.axis?.min ?? 0) : axis.min; const hi = norm.empty ? 1 : labels ? Math.max(0, ...values, o.axis?.max ?? 0) : axis.max; const span = hi - lo || 1;
  const nameWidth = vertical ? 0 : Math.min(Math.max(0, ...rows.map((r) => width(r.name))) + 10, W * 0.4); const room = labels ? widest + 7 : 0; const negative = lo < 0;
  const x0 = vertical ? (tickWidth ? tickWidth + 10 : 1) : Math.max(nameWidth + (negative ? room : 0), side[0]); const x1 = vertical ? W - 1 : W - Math.max(room, side[1], 2);
  const y0 = legendHeight + (vertical ? (labels ? 18 : 8) : 4 + over); const y1 = H - (vertical ? (labels && negative ? 40 : 24) : ticks.length ? 22 : 4);
  const at = (v) => { const t = (v - lo) / span; return vertical ? y1 - t * (y1 - y0) : x0 + t * (x1 - x0); }; const band = (vertical ? x1 - x0 : y1 - y0) / Math.max(1, n); const thick = Math.max(1, thickOf(band)); const named = names(band);
  const cross = (r, k, j) => (vertical ? x0 : y0) + band * (r + 0.5) - (m * thick + (m - 1) * 2) / 2 + j * (thick + 2);

  const points = []; let drawn = '';
  if (!norm.empty) rows.forEach((r, k) => {
    const mid = (vertical ? x0 : y0) + band * (k + 0.5);
    if (!vertical) drawn += label(nameWidth - 10, mid, fitText(r.name, nameWidth - 10, width), { cls: r.name === highlight ? 'kcx__cat kcx__strong' : 'kcx__cat', anchor: 'end', full: r.name });
    else if (k % named.every === 0) drawn += label(mid, H - 9, named.text(r.name), { cls: r.name === highlight ? 'kcx__cat kcx__strong' : 'kcx__cat', anchor: 'middle', full: r.name });
    r.values.forEach((v, j) => {
      const c = cross(k, r, j); const centre = c + thick / 2;
      if (v === null) { drawn += label(vertical ? centre : at(0) + 6, vertical ? at(0) - 9 : centre, '–', { anchor: vertical ? 'middle' : 'start' }); return; }
      const a = at(0); const b = at(v); const s = slot(r, j); const text = fmt(v); const out = v < 0 ? -1 : 1;
      if (v !== 0) drawn += `<g${markStyle(s)}>${mark('ID', s, bar(vertical, a, b, c, thick))}</g>`;
      if (labels) drawn += vertical ? label(centre, b - out * 9, text, { cls: 'kcx__val', anchor: 'middle' }) : label(b + out * 6, centre, text, { cls: 'kcx__val', anchor: out < 0 ? 'end' : 'start' });
      points.push({ index: r.i, x: vertical ? centre : (a + b) / 2, y: vertical ? (a + b) / 2 : centre, w: vertical ? thick : Math.max(Math.abs(b - a), 1), h: vertical ? Math.max(Math.abs(b - a), 1) : thick, title: r.name, rows: [{ name: norm.series[j].name, value: text, color: colorOf(s) }, ...(reference ? [{ name: reference.label || 'Reference', value: fmt(reference.value), color: 'transparent' }] : [])] });
    });
  });
  const body = (id) => {
    let s = textures(id, norm.series.map((_, k) => SLOTS[k].texture)) + legend(items(id), { width: W, text: width }).svg;
    if (ticks.length) s += grid(axis, ticks, vertical ? { at, vertical, from: x0, to: x1, labelAt: x0 - 8 } : { at, vertical, from: y0, to: y1, labelAt: y1 + 13 });
    s += drawn.replaceAll('url(#ID-', `url(#${id}-`) + `<path class='kcx__zero' d='${vertical ? `M${r2(x0)} ${r2(at(0))}H${r2(x1)}` : `M${r2(at(0))} ${r2(y0)}V${r2(y1)}`}'/>`;
    if (reference) s += `<path class='kcp-ref' d='${vertical ? `M${r2(x0)} ${r2(at(reference.value))}H${r2(x1)}` : `M${r2(at(reference.value))} ${r2(y0)}V${r2(y1)}`}'/>${reference.label ? (vertical ? label(x1, at(reference.value) - 8, reference.label, { anchor: 'end' }) : label(Math.min(at(reference.value), W - width(reference.label)), y0 - 9, reference.label)) : ''}`;
    return s;
  };
  return drawing({ fn: BAR, chart: 'bar', title, W, H, o, env, points, empty: norm.empty, body, seed: [norm.categories, norm.series], desc: describeSeries(norm, fmt) + (reference ? ` ${reference.label || 'Reference'}: ${fmt(reference.value)}.` : ''), table: o.table ? srTable(norm, fmt, title) : '', attrs: ` data-kc-orientation='${vertical ? 'vertical' : 'horizontal'}'` });
}

// ------------------------------------------------------------------ marks for cards and table cells
const small = (fn, chart, o, env, title, canvas, empty) => ({ html: shell({ chart, style: 'plain', title, canvas: (env?.mounted ? '' : `<style>${PLAIN_CSS}</style>`) + canvas, env, attrs: ` data-theme='${themeOf(fn, o)}'${empty ? " data-empty='true'" : ''}` }), canvas, points: [], responsive: false });

export function plainSpark(norm, o, env) {
  const fn = 'renderSparkline'; const fmt = numberFormat(fn, o, { decimals: 1 }); const s = norm.series[0]; const name = o.title ?? s?.name ?? 'Trend';
  const { width: W, height: H } = sizeOption(fn, o, {}, { width: 120, height: 32 }, { width: 24, height: 12 }); const known = norm.empty ? [] : s.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  const svg = (said, inner) => `<svg class='kcx kcx-spark' viewBox='0 0 ${r2(W)} ${r2(H)}' width='${r2(W)}' height='${r2(H)}' role='img' aria-label='${esc(o.description ?? said)}'>${inner}</svg>`;
  if (!known.length) return small(fn, 'sparkline', o, env, name, svg(`${name}: no data`, label(0, H / 2, '–')), true);
  const v = known.map((i) => s.values[i]); const lo = Math.min(...v); const hi = Math.max(...v); const t = places(norm.categories); const X = (i) => 2 + t[i] * (W - 7); const Y = (y) => (hi === lo ? H / 2 : H - 4 - ((y - lo) / (hi - lo)) * (H - 8));
  const runs = []; known.forEach((i, k) => { if (k && known[k - 1] === i - 1) runs.at(-1).push(i); else runs.push([i]); }); const line = (r) => r.map((i, k) => `${k ? 'L' : 'M'}${r2(X(i))} ${r2(Y(s.values[i]))}`).join(''); const end = known.at(-1); const long = runs.filter((r) => r.length > 1);
  const low = known.find((i) => s.values[i] === lo); const high = known.find((i) => s.values[i] === hi);
  return small(fn, 'sparkline', o, env, name, svg(`${name}, ${norm.labels[known[0]]} to ${norm.labels[end]}: ${fmt(v[0])} to ${fmt(v.at(-1))}, low ${fmt(lo)} (${norm.labels[low]}), high ${fmt(hi)} (${norm.labels[high]})`,
    `<g${markStyle(SLOTS[0])}>${flag(fn, 'area', o.area, false) ? long.map((r) => `<path class='kcp-area' d='${line(r)}V${r2(H)}H${r2(X(r[0]))}z'/>`).join('') : ''}${long.length ? `<path class='kcp-line' d='${long.map(line).join('')}'/>` : ''}${runs.filter((r) => r.length === 1 && r[0] !== end).map((r) => `<circle class='kcm' cx='${r2(X(r[0]))}' cy='${r2(Y(s.values[r[0]]))}' r='1.5'/>`).join('')}<circle class='kcm kcm-dot' cx='${r2(X(end))}' cy='${r2(Y(s.values[end]))}' r='3'/></g>`), false);
}

/** The change as text with an arrow: the arrow says up or down, the colour better or worse. m comes from pillInput in spark.mjs. */
export function plainPill(m, o, env) {
  const fn = 'renderDeltaPill'; const fmt = numberFormat(fn, o, { decimals: 1 }); const none = m.empty || m.value === null; const has = !none && m.previous !== null; const change = has ? m.value - m.previous : null;
  if (o.highlight !== undefined && !['sign', 'none'].includes(o.highlight)) fail(fn, `options.highlight must be "sign" or "none" in the "plain" style, got ${JSON.stringify(o.highlight)}`);
  const tone = !change || o.highlight === 'none' ? 'even' : (change > 0) !== !!o.lowerIsBetter ? 'good' : 'bad'; const text = !has ? '–' : change === 0 ? fmt(0) : `${change > 0 ? '↑' : '↓'} ${fmt(Math.abs(change))}`;
  const said = o.description ?? (none ? `${m.name}: no data` : !has ? `${m.label ?? m.name}: no previous value` : `${m.series ? m.label : m.name}: ${change === 0 ? 'no change' : `${change > 0 ? 'up' : 'down'} ${fmt(Math.abs(change))}`}${m.series ? ` on ${m.previousLabel}` : ''}${tone === 'good' ? ', better' : tone === 'bad' ? ', worse' : ''}`);
  return { ...small(fn, 'delta-pill', o, env, m.name, `<span class='kcp-pill' data-tone='${tone}' role='img' aria-label='${esc(said)}'>${esc(text)}</span>`, none), width: 90, height: 24 };
}
