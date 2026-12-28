/**
 * Style "plain": the neutral look of the other kits (Inter, one accent, light and dark) for any page. Line and area chart, bars and grouped
 * bars, sparkline and delta pill are drawn here; the kit's own chart types take the same style through marks.mjs. Original code.
 */
import { esc, r2, fail, sizeOption, numberFormat, describeSeries, srTable, shell, oneOf, highlightOption, referenceLabel } from './core.mjs';
import { drawable, niceAxis, plus, same } from './scale.mjs';
import { SLOTS, colorOf, markStyle, textures, flag, needHeight, ruler, fitText, label, axisLabels, legend, swatch, mark, grid, spacedAxis, overhang, bandLabels, drawing } from './marks.mjs';
import { PLAIN_CSS } from './plain-css.mjs';

const LINE = 'renderLineChart'; const BAR = 'renderBarChart';
const BENCHMARKS = [{ role: 'benchmark', color: '#7D8898', texture: 'dash' }, { role: 'benchmark', color: '#7D8898', texture: 'dots' }]; // one colour, two dashes
const dashOf = (slot) => (BENCHMARKS.includes(slot) ? ` data-dash='${slot === BENCHMARKS[0] ? '' : slot.texture}'` : '');
const QUIET = { role: 'quiet', color: '#B3BDCA', texture: 'quiet' };
const themeOf = (fn, o) => oneOf(fn, 'theme', o.theme, ['light', 'dark', 'auto'], 'light');

/** options.reference: a number or { value, label }: a dashed line that is not a series. */
function referenceOption(fn, v) {
  if (v === undefined || v === null || v === false) return null;
  const r = typeof v === 'object' ? v : { value: v };
  if (typeof r.value !== 'number' || !Number.isFinite(r.value) || !drawable(r.value)) fail(fn, `options.reference must be a number or { value, label }, got ${JSON.stringify(v)}`);
  return { value: r.value, label: referenceLabel(fn, r.label) };
}
/** The reference line as a row of the legend: for a name that finds no free place at the line itself. */
const referenceKey = (reference) => ({ name: reference.label, w: 16, key: (x, y) => `<path class='kcp-ref' d='M${r2(x)} ${r2(y)}h16'/>` });
/** The first of the places [x, y] (left end, middle line) where a text of width w meets none of the boxes [left, top, right, bottom], inside top and bottom. */
const freePlace = (list, w, boxes, top, bottom) => list.find(([x, y]) => y - 5 >= top && y + 5 <= bottom && !boxes.some((b) => x < b[2] + 3 && x + w > b[0] - 3 && y - 6 < b[3] && y + 6 > b[1]));
/** The reference line from a to b, left open where a value stands on it: holes = [start, end]. */
const referenceLine = (upright, across, a, b, holes) => { let d = ''; let from = a; for (const [p, q] of [...holes.sort((x, y) => x[0] - y[0]), [b, b]]) { if (p - from > 1) d += upright ? `M${r2(across)} ${r2(from)}V${r2(p)}` : `M${r2(from)} ${r2(across)}H${r2(p)}`; from = Math.max(from, q); } return `<path class='kcp-ref' d='${d}'/>`; };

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
export function plainLine(norm, o, env, atLine = true) { // atLine: the name of the reference line stands at the line, not in the legend
  const title = o.title ?? (norm.empty ? 'Line chart' : norm.series.map((s) => s.name).join(', '));
  const fmt = numberFormat(LINE, o, { decimals: 1 }); const width = ruler(LINE, o, env);
  const reference = referenceOption(LINE, o.reference); const labels = oneOf(LINE, 'labels', o.labels, ['last', 'all', 'none'], 'last');
  const area = flag(LINE, 'area', o.area, false); const n = norm.labels.length;
  const solid = norm.series.filter((s) => s.role !== 'benchmark');
  if (area && solid.length > 1) fail(LINE, `options.area fills one line; the data has ${solid.length}. Areas over one another hide each other: use a stacked chart or plain lines`);
  if (area && (o.axis?.min > 0 || o.axis?.max < 0)) fail(LINE, `options.axis must hold zero under an area, got ${JSON.stringify(o.axis)}: the filled height is read as the value`);
  const slot = norm.series.map((s) => (s.role === 'benchmark' ? BENCHMARKS[norm.series.filter((q) => q.role === 'benchmark').indexOf(s)] : SLOTS[solid.indexOf(s)]));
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
    return list.every((e) => Math.abs(e.y - e.want) <= 14 && e.y >= Math.max(5, top - 14)) ? list : null;
  };
  const many = norm.series.length > 1; const headroom = labels === 'all' ? 20 : 10; const endWidth = (e, named) => width(e.text) * 1.06 + (named ? width(e.name) + 6 : 0);
  let named = false; let at = null;
  if (!norm.empty && many && labels !== 'none' && o.legend !== true && ends.every((e) => e.v !== null) && Math.max(...ends.map((e) => endWidth(e, true))) <= W * 0.32) { at = spread(headroom + (atLine ? 0 : legend([referenceKey(reference)], { width: W, text: width }).height)); named = at !== null; }
  const items = () => [...(many && !named && flag(LINE, 'legend', o.legend, true) ? norm.series.map((s, k) => ({ name: s.name, w: 16, key: (x, y) => `<g${markStyle(slot[k])}><path class='kcp-line'${dashOf(slot[k])} d='M${r2(x)} ${r2(y)}h16'/></g>` })) : []), ...(atLine || norm.empty ? [] : [referenceKey(reference)])];
  const legendHeight = legend(items(''), { width: W, text: width }).height; const y0 = legendHeight + headroom;
  if (!norm.empty) needHeight(LINE, H, y0 + 60, 'the legend and the lines');
  if (!norm.empty && !named && labels !== 'none') at = spread(y0);
  const x0 = tickWidth + 10; if (at && W - x0 - Math.max(0, ...at.map((e) => endWidth(e, named))) < W * 0.3) { if (named) return plainLine(norm, { ...o, legend: true }, env, atLine); at = null; } // values that would leave the lines no room are left to the tooltip and the text alternative
  // Ends that stand close together have their names moved apart: then a short line in the colour of the series leads from the end to its name.
  const led = named && at.some((e) => Math.abs(e.y - e.want) > 3); const gap = led ? 20 : 9;
  const right = at && at.length ? Math.max(...at.map((e) => endWidth(e, named))) + gap + 1 : 6;
  const last = n ? width(norm.labels[n - 1]) / 2 : 0; const x1 = W - Math.max(right, Math.min(last, 24));
  const t = places(norm.categories); const X = (i) => x0 + t[i] * (x1 - x0); const Y = (v) => y1 - ((v - axis.min) / span) * (y1 - y0);

  // Category labels: every k-th, so that none touches the next; the last one always. At the edge of the chart a name moves in.
  const shown = []; const names = norm.labels.map((l) => fitText(l, 120, width)); const wide = names.map(width);
  const spot = (i) => { const x = X(i); const half = wide[i] / 2; return x + half > W ? [W - wide[i], W, 'end', W] : x - half < 0 ? [0, wide[i], 'start', 0] : [x - half, x + half, 'middle', x]; };
  if (n) { let every = 1; const clear = (list) => list.every((i, k) => !k || spot(i)[0] - spot(list[k - 1])[1] >= 10); const pick = () => { const list = []; for (let i = n - 1; i >= 0; i -= every) list.unshift(i); return list; }; while (every < n && !clear(pick())) every += 1; shown.push(...pick()); }

  // The lines as a row of small boxes [left, top, right, bottom]: no value and no name may stand on them.
  const tracesOf = (list) => list.flatMap((s) => s.values.flatMap((v, i, all) => { if (v === null) return []; const next = all[i + 1] ?? null; if (next === null) return [[X(i), Y(v), X(i), Y(v)]]; const steps = Math.ceil((X(i + 1) - X(i)) / 4); const p = (k) => [X(i) + (k / steps) * (X(i + 1) - X(i)), Y(v) + (k / steps) * (Y(next) - Y(v))];
    return Array.from({ length: steps }, (_, k) => { const [c, d] = [p(k), p(k + 1)]; return [c[0], Math.min(c[1], d[1]), d[0], Math.max(c[1], d[1])]; }); }));
  // Values at the points of the first line (labels: 'all'): over the point, in a valley under it, on a slope beside the line, else where it is free around the point; none over an axis number, a name at a line's end or the line itself. Where another line is in the way the value stands on that one, with a rim in the colour of the ground.
  const said = [];
  if (!norm.empty && labels === 'all' && solid[0]) { let free = -Infinity; const own = solid[0].values; const mine = tracesOf([solid[0]]); const others = tracesOf(norm.series.filter((s) => s !== solid[0])); const ends = (at ?? []).map((e) => [x1 + gap - 1, e.y - 7, W, e.y + 7]); own.forEach((v, i) => { if (v === null || (at && i === n - 1)) return; const half = width(fmt(v)) / 2; const near = [own[i - 1] ?? null, own[i + 1] ?? null]; const low = near.some((q) => q !== null) && near.every((q) => q === null || q >= v);
    const beside = low || near.includes(null) || (near[0] <= v && near[1] <= v) ? 0 : near[0] > v ? half + 3 : -half - 3; const place = (dx, dy) => [Math.min(Math.max(X(i) + dx - half, x0 - 4), W - 2 * half), Y(v) + dy];
    const spots = [place(beside, low ? 13 : -12), ...[-12, 13].flatMap((dy) => [0, -half - 3, half + 3].map((dx) => place(dx, dy))).filter(([x]) => x >= free + 4)]; const taken = [...mine, ...ends, ...said.slice(-9).map((q) => [q.x - q.half, q.y - 6, q.x + q.half, q.y + 6])];
    const clear = freePlace(spots, 2 * half, [...taken, ...others], legendHeight, y1 + 19); const spot = clear ?? freePlace(spots, 2 * half, taken, legendHeight, y1 + 19);
    if (!spot) return; free = Math.max(free, spot[0] + 2 * half); said.push({ x: spot[0] + half, y: spot[1], half, text: fmt(v), over: !clear }); }); }
  // The name of the reference line: over or under it, at its left or right end, where neither another text nor a line of the chart stands. Without such a place the legend names it.
  let refAt = null;
  if (!norm.empty && reference?.label && atLine) { const w = width(reference.label); const y = Y(reference.value); refAt = w > x1 - x0 - 4 ? null : freePlace([[x0 + 2, y - 8], [x0 + 2, y + 9], [x1 - 2 - w, y - 8], [x1 - 2 - w, y + 9]], w, [...said.map((q) => [q.x - q.half, q.y - 6, q.x + q.half, q.y + 6]), ...(at ?? []).map((e) => [x1 + gap, e.y - 6, W, e.y + 6]), ...tracesOf(norm.series)], legendHeight, y1 + 4); if (!refAt) return plainLine(norm, o, env, false); }

  const body = () => {
    let s = legend(items(), { width: W, text: width }).svg + grid(axis, ticks, { at: Y, vertical: true, from: x0, to: x1, labelAt: x0 - 8 });
    if (axis.min < 0 && axis.max > 0) s += `<path class='kcx__zero' d='M${r2(x0)} ${r2(Y(0))}H${r2(x1)}'/>`;
    for (const i of shown) { const [, , anchor, x] = spot(i); s += label(x, H - 9, names[i], { anchor, full: norm.labels[i] }); }
    if (reference) s += `${referenceLine(false, Y(reference.value), x0, x1, said.filter((q) => Math.abs(q.y - Y(reference.value)) < 7).map((q) => [q.x - q.half - 2, q.x + q.half + 2]))}${refAt ? label(refAt[0], refAt[1], reference.label) : ''}`;
    [...norm.series.keys()].sort((a, b) => BENCHMARKS.includes(slot[b]) - BENCHMARKS.includes(slot[a]) || b - a).forEach((k) => {
      const v = norm.series[k].values; const runs = []; v.forEach((y, i) => { if (y === null) return; if (i && v[i - 1] !== null) runs.at(-1).push(i); else runs.push([i]); });
      const line = (run) => run.map((i, j) => `${j ? 'L' : 'M'}${r2(X(i))} ${r2(Y(v[i]))}`).join(''); const floor = Y(Math.min(Math.max(0, axis.min), axis.max));
      const long = runs.filter((r) => r.length > 1); let g = '';
      if (area && !BENCHMARKS.includes(slot[k])) g += long.map((r) => `<path class='kcp-area' d='${line(r)}V${r2(floor)}H${r2(X(r[0]))}z'/>`).join('');
      if (long.length) g += `<path class='kcp-line'${dashOf(slot[k])} d='${long.map(line).join('')}'/>`;
      const dots = new Set(runs.filter((r) => r.length === 1).map((r) => r[0])); if (labels === 'all' && k === norm.series.indexOf(solid[0])) v.forEach((y, i) => y !== null && dots.add(i)); if (labels !== 'none' && v[n - 1] !== null) dots.add(n - 1);
      g += [...dots].map((i) => `<circle class='kcm kcm-dot' cx='${r2(X(i))}' cy='${r2(Y(v[i]))}' r='4'/>`).join('');
      s += `<g${markStyle(slot[k])}>${g}</g>`;
    });
    for (const q of said) s += label(q.x, q.y, q.text, { cls: q.over ? 'kcx__val kcp-over' : 'kcx__val', anchor: 'middle' });
    for (const e of at ?? []) s += `${led ? `<g style='--kc-mark:${colorOf(slot[e.k])}'><path class='kcp-lead' d='M${r2(x1 + 4)} ${r2(Y(e.v))}L${r2(x1 + gap - 4)} ${r2(e.y)}'/></g>` : ''}<text class='kcx__val' x='${r2(x1 + gap)}' y='${r2(e.y)}'><tspan class='kcx__strong'>${esc(e.text)}</tspan>${named ? `<tspan> ${esc(e.name)}</tspan>` : ''}</text>`;
    return s;
  };
  const points = norm.empty ? [] : norm.labels.map((c, i) => { const v = norm.series.map((s) => s.values[i]).find((x) => x !== null); return v === undefined ? null : { index: i, x: X(i), y: Y(v), title: c, rows: norm.series.map((s, k) => ({ name: s.name, value: s.values[i] === null ? '–' : fmt(s.values[i]), color: colorOf(slot[k]), dashed: BENCHMARKS.includes(slot[k]) })) }; }).filter(Boolean);
  return drawing({ fn: LINE, chart: 'line', title, W, H, o: { ...o, patterns: undefined }, env, points, empty: norm.empty, body, seed: [norm.categories, norm.series], desc: describeSeries(norm, fmt) + (reference ? ` ${reference.label || 'Reference'}: ${fmt(reference.value)}.` : ''), table: o.table ? srTable(norm, fmt, title) : '', extra: { hit: 'x' } });
}

// ------------------------------------------------------------------ bars
/** A bar from a to b along the value axis, 4 px round at b, where the value is; square where it stands on the zero line. */
function bar(vertical, a, b, cross, thick) {
  const s = Math.sign(b - a); const r = Math.min(4, thick / 2, Math.abs(b - a)); const P = (al, cr) => (vertical ? `${r2(cr)} ${r2(al)}` : `${r2(al)} ${r2(cr)}`);
  return `M${P(a, cross)}L${P(b - s * r, cross)}Q${P(b, cross)} ${P(b, cross + r)}L${P(b, cross + thick - r)}Q${P(b, cross + thick)} ${P(b - s * r, cross + thick)}L${P(a, cross + thick)}z`;
}

export function plainBars(norm, o, env, atLine = true) { // atLine as in plainLine
  const title = o.title ?? (norm.empty ? 'Bar chart' : norm.series.map((s) => s.name).join(', '));
  const fmt = numberFormat(BAR, o, { decimals: 1 }); const width = ruler(BAR, o, env); const reference = referenceOption(BAR, o.reference);
  const wanted = oneOf(BAR, 'orientation', o.orientation, ['auto', 'vertical', 'horizontal'], 'auto'); const highlight = highlightOption(BAR, o.highlight, norm.labels); const m = Math.max(1, norm.series.length);
  if (highlight !== null && m > 1) fail(BAR, 'options.highlight needs one series: with several the colours name the series');
  let rows = norm.labels.map((name, i) => ({ name, i, values: norm.series.map((s) => s.values[i]) }));
  if (o.sort === 'desc' || o.sort === 'asc') rows = [...rows].sort((a, b) => (a.values[0] === null) - (b.values[0] === null) || (o.sort === 'asc' ? 1 : -1) * (a.values[0] - b.values[0]));
  else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(BAR, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  if (o.axis?.min > 0 || o.axis?.max < 0) fail(BAR, `options.axis must hold zero, got ${JSON.stringify(o.axis)}: a bar that does not start at zero has the wrong length`);
  const n = rows.length; const probe = sizeOption(BAR, o, env, { width: 560, height: 240 }, { width: 200, height: 100 }).width; const wantLabels = flag(BAR, 'labels', o.labels, true);
  // A value at every bar replaces the axis; where the values do not fit, or are not wanted, the axis comes back.
  const between = (band) => (band * 0.78 < m * 5 ? 0 : 2); const thickOf = (band, upright) => Math.min((band * (m === 1 ? 0.62 : 0.78) - (m - 1) * between(band)) / m, upright ? 56 / Math.sqrt(m) : 20);
  const widest = Math.max(0, ...rows.flatMap((r) => r.values).map((v) => (v === null ? 8 : width(fmt(v))))); const over = (band) => wantLabels && widest <= (m === 1 ? band - 4 : thickOf(band, true) - 1);
  const column = (probe - 12) / Math.max(1, n); // the width of a column, less with an axis beside the columns
  const vertical = wanted === 'vertical' || (wanted === 'auto' && n <= 14 && bandLabels(norm.labels, over(column) ? column : column - (widest + 10) / Math.max(1, n), width).fits);
  const slot = (r, k) => (m > 1 ? SLOTS[k] : highlight !== null && r.name !== highlight ? QUIET : SLOTS[0]);
  const items = (id) => [...(m > 1 && flag(BAR, 'legend', o.legend, true) ? norm.series.map((s, k) => ({ name: s.name, key: swatch(id, SLOTS[k]) })) : []), ...(atLine || norm.empty ? [] : [referenceKey(reference)])];
  const legendHeight = legend(items(''), { width: probe, text: width }).height; const step = m === 1 ? 30 : m * 17 + 12; const above = !vertical && reference?.label ? 16 : 0; // the name of the reference line stands over the bars
  const { width: W, height: H } = sizeOption(BAR, o, env, { width: 560, height: vertical ? 240 : legendHeight + n * step + 8 + above }, { width: 200, height: 60 });
  if (!norm.empty) needHeight(BAR, H, legendHeight + (vertical ? 90 : 10 + n * m * 8), vertical ? 'the legend and the columns' : `the legend and ${n} rows of bars`);
  const values = rows.flatMap((r) => r.values).filter((v) => v !== null).concat(reference ? [reference.value] : []);
  const nameOf = (r) => (r.name === highlight ? width.bold : width);
  const nameWidth = vertical ? 0 : Math.min(Math.max(0, ...rows.map((r) => nameOf(r)(r.name))) + 10, W * 0.4); const below = values.some((v) => v < 0) || o.axis?.min < 0; const room = widest + 7;
  const labels = wantLabels && (vertical ? over((W - 4) / Math.max(1, n)) : thickOf((H - legendHeight - 8 - above) / Math.max(1, n)) >= 9 && W - nameWidth - room * (below ? 2 : 1) >= W * 0.3);
  const plot = (texts) => { const side = overhang(texts, width); return vertical ? [texts.length ? Math.max(...texts.map(width)) + 10 : 1, W - 1] : labels ? [nameWidth + (below ? room : 0), W - room] : [Math.max(nameWidth, side[0]), W - Math.max(side[1], 2)]; };
  const axisOf = (count) => axisOption(BAR, o.axis, values, true, count); const print = (list) => axisLabels(BAR, o, list); const upright = Math.max(2, Math.min(5, Math.floor(H / 45)));
  const { axis, ticks } = norm.empty ? { axis: null, ticks: [] } : labels ? { axis: axisOf(4), ticks: [] } : vertical ? { axis: axisOf(upright), ticks: print(axisOf(upright).ticks) } : spacedAxis(4, axisOf, print, plot, width);
  const lo = norm.empty ? 0 : labels ? Math.min(0, ...values, o.axis?.min ?? 0) : axis.min; const hi = norm.empty ? 1 : labels ? Math.max(0, ...values, o.axis?.max ?? 0) : axis.max; const span = hi - lo || 1;
  const [x0, x1] = plot(ticks);
  const y0 = legendHeight + (vertical ? (labels ? 18 : 8) : 4 + above); const y1 = H - (vertical ? (labels && lo < 0 ? 40 : 24) : ticks.length ? 22 : 4);
  const at = (v) => { const t = (v - lo) / span; return vertical ? y1 - t * (y1 - y0) : x0 + t * (x1 - x0); }; const band = (vertical ? x1 - x0 : y1 - y0) / Math.max(1, n); const thick = thickOf(band, vertical); const pitch = thick + between(band); const names = bandLabels(rows.map((r) => r.name), band, width);
  const cross = (r, k, j) => (vertical ? x0 : y0) + band * (r + 0.5) - ((m - 1) * pitch + thick) / 2 + j * pitch;

  const points = []; let drawn = ''; const taken = []; const said = []; // boxes of the bars and their values; of the values alone
  const up = hi > 0 || lo === 0; // where a dash stands: beyond the zero line, as a value does; before it only where all bars go that way
  if (!norm.empty) rows.forEach((r, k) => {
    const mid = (vertical ? x0 : y0) + band * (k + 0.5);
    if (!vertical) drawn += label(nameWidth - 10, mid, fitText(r.name, nameWidth - 10, nameOf(r)), { cls: r.name === highlight ? 'kcx__cat kcx__strong' : 'kcx__cat', anchor: 'end', full: r.name });
    else drawn += names.draw(k, r.name, mid, H - 9, W, r.name === highlight);
    r.values.forEach((v, j) => {
      const c = cross(k, r, j); const centre = c + thick / 2;
      if (v === null) { const y = at(0) + (up ? -9 : 9); // no value: a dash, where it does not run into the next one
        if (!vertical) { drawn += up ? label(at(0) + 6, centre, '–') : label(at(0) - 6, centre, '–', { anchor: 'end' }); said.push(up ? [at(0) + 6, centre - 5, at(0) + 14, centre + 5] : [at(0) - 14, centre - 5, at(0) - 6, centre + 5]); } else if ((m === 1 ? band : pitch) >= width('–') + 3) { drawn += label(centre, y, '–', { anchor: 'middle' }); said.push([centre - 4, y - 5, centre + 4, y + 5]); }
        return; }
      const a = at(0); const b = at(v); const s = slot(r, j); const text = fmt(v); const out = v < 0 ? -1 : 1;
      if (v !== 0) drawn += `<g${markStyle(s)}>${mark('ID', s, bar(vertical, a, b, c, thick))}</g>`;
      if (labels) said.push(vertical ? [centre - width(text) / 2, b - out * 9 - 6, centre + width(text) / 2, b - out * 9 + 6] : [out < 0 ? b - 6 - width(text) : b + 6, centre - 6, out < 0 ? b - 6 : b + 6 + width(text), centre + 6]);
      if (vertical) taken.push([c, Math.min(a, b), c + thick, Math.max(a, b)]);
      if (labels) drawn += vertical ? label(centre, b - out * 9, text, { cls: 'kcx__val', anchor: 'middle' }) : label(b + out * 6, centre, text, { cls: 'kcx__val', anchor: out < 0 ? 'end' : 'start' });
      points.push({ index: r.i, x: vertical ? centre : (a + b) / 2, y: vertical ? (a + b) / 2 : centre, w: vertical ? thick : Math.max(Math.abs(b - a), 1), h: vertical ? Math.max(Math.abs(b - a), 1) : thick, title: r.name, rows: [{ name: norm.series[j].name, value: text, color: colorOf(s) }, ...(reference ? [{ name: reference.label || 'Reference', value: fmt(reference.value), color: 'transparent' }] : [])] });
    });
  });
  // Over columns the name of the reference line stands at the line, at its right or left end, where it covers neither a column nor a value; without such a place the legend names it.
  let refAt = null;
  if (!norm.empty && reference?.label && atLine) { const w = width(reference.label); const v = at(reference.value); refAt = !vertical ? [Math.max(0, Math.min(v, W - w)), y0 - 9] : w > x1 - x0 ? null : freePlace([[x1 - w, v - 8], [x0 + 2, v - 8], [x1 - w, v + 9], [x0 + 2, v + 9]], w, [...taken, ...said], legendHeight, y1 + 4); if (!refAt) return plainBars(norm, o, env, false); }
  const body = (id) => {
    let s = textures(id, norm.series.map((_, k) => SLOTS[k].texture)) + legend(items(id), { width: W, text: width }).svg;
    if (ticks.length) s += grid(axis, ticks, vertical ? { at, vertical, from: x0, to: x1, labelAt: x0 - 8 } : { at, vertical, from: y0, to: y1, labelAt: y1 + 13 });
    s += drawn.replaceAll('url(#ID-', `url(#${id}-`) + `<path class='kcx__zero' d='${vertical ? `M${r2(x0)} ${r2(at(0))}H${r2(x1)}` : `M${r2(at(0))} ${r2(y0)}V${r2(y1)}`}'/>`;
    if (reference) { const v = at(reference.value); const q = vertical ? 1 : 0; s += referenceLine(!vertical, v, vertical ? x0 : y0, vertical ? x1 : y1, said.filter((b) => v > b[q] - 1 && v < b[q + 2] + 1).map((b) => [b[1 - q] - 2, b[3 - q] + 2])); }
    if (reference) s += `${refAt ? label(refAt[0], refAt[1], fitText(reference.label, W, width), { full: reference.label }) : ''}`;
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
  const v = known.map((i) => s.values[i]); const lo = Math.min(...v); const hi = Math.max(...v); const t = places(norm.categories); const X = (i) => 2 + t[i] * (W - 7); const Y = (y) => (same(hi, lo) ? H / 2 : H - 4 - ((y - lo) / (hi - lo)) * (H - 8));
  const runs = []; known.forEach((i, k) => { if (k && known[k - 1] === i - 1) runs.at(-1).push(i); else runs.push([i]); }); const line = (r) => r.map((i, k) => `${k ? 'L' : 'M'}${r2(X(i))} ${r2(Y(s.values[i]))}`).join(''); const end = known.at(-1); const long = runs.filter((r) => r.length > 1);
  const low = known.find((i) => s.values[i] === lo); const high = known.find((i) => s.values[i] === hi);
  return small(fn, 'sparkline', o, env, name, svg(`${name}, ${norm.labels[known[0]]} to ${norm.labels[end]}: ${fmt(v[0])} to ${fmt(v.at(-1))}, low ${fmt(lo)} (${norm.labels[low]}), high ${fmt(hi)} (${norm.labels[high]})`,
    `<g${markStyle(SLOTS[0])}>${flag(fn, 'area', o.area, false) ? long.map((r) => `<path class='kcp-area' d='${line(r)}V${r2(H)}H${r2(X(r[0]))}z'/>`).join('') : ''}${long.length ? `<path class='kcp-line' d='${long.map(line).join('')}'/>` : ''}${runs.filter((r) => r.length === 1 && r[0] !== end).map((r) => `<circle class='kcm' cx='${r2(X(r[0]))}' cy='${r2(Y(s.values[r[0]]))}' r='1.5'/>`).join('')}<circle class='kcm kcm-dot' cx='${r2(X(end))}' cy='${r2(Y(s.values[end]))}' r='3'/></g>`), false);
}

/** The change as text with an arrow: the arrow says up or down (so format.sign is not used), the colour better or worse. m comes from pillInput in spark.mjs. */
export function plainPill(m, o, env) {
  const fn = 'renderDeltaPill'; const fmt = numberFormat(fn, o.format && typeof o.format === 'object' ? { ...o, format: { ...o.format, sign: false } } : o, { decimals: 1 }); const none = m.empty || m.value === null; const has = !none && m.previous !== null; const exact = has ? plus(m.value, -m.previous) : null; const change = exact !== null && fmt(Math.abs(exact)) === fmt(0) ? 0 : exact; // what is printed as 0.0 has no direction
  if (o.highlight !== undefined && !['sign', 'none'].includes(o.highlight)) fail(fn, `options.highlight must be "sign" or "none" in the "plain" style, got ${JSON.stringify(o.highlight)}`);
  const tone = !change || o.highlight === 'none' ? 'even' : (change > 0) !== !!o.lowerIsBetter ? 'good' : 'bad'; const text = !has ? '–' : change === 0 ? fmt(0) : `${change > 0 ? '↑' : '↓'} ${fmt(Math.abs(change))}`;
  const said = o.description ?? (none ? `${m.name}: no data` : !has ? `${m.label ?? m.name}: no previous value` : `${m.series ? m.label : m.name}: ${change === 0 ? 'no change' : `${change > 0 ? 'up' : 'down'} ${fmt(Math.abs(change))}`}${m.series ? ` on ${m.previousLabel}` : ''}${tone === 'good' ? ', better' : tone === 'bad' ? ', worse' : ''}`);
  return { ...small(fn, 'delta-pill', o, env, m.name, `<span class='kcp-pill' data-tone='${tone}' role='img' aria-label='${esc(said)}'>${esc(text)}</span>`, none), width: 90, height: 24 };
}
