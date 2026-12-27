/**
 * Stacked bar and column chart — renderStackedBarChart(data, options) / mountStackedBarChart(target, data, options).
 *
 * data    { categories, series: [{ name, values: (number|null)[] }] } — the parts of each bar, at most six, drawn from the
 *         zero line outwards in the order of the legend. Negative parts stack on the other side of the zero line.
 * options mode 'value' (default) or 'share' (every bar is 100 %), orientation 'vertical', 'horizontal' or 'auto'
 *         (default: columns while every name fits under its column and every total over it, otherwise bars), sort, labels, legend, words,
 *         incomplete: categories whose values are not all known: their total is marked like that of a bar with a part that is null.
 *         The asterisk of such a bar also stands where labels is false or its number finds no room
 */
import { fail, pickStyle, sizeOption, seriesData, numberFormat, describeSeries, srTable, mountChart, oneOf } from './core.mjs';
import { niceAxis, plus } from './scale.mjs';
import { SLOTS, colorOf, markStyle, mark, box, textures, flag, needHeight, wordsOption, ruler, fitText, label, axisLabels, shareFormat, legend, swatch, grid, spacedAxis, overhang, bandLabels, drawing } from './marks.mjs';

const FN = 'renderStackedBarChart';
export const STACKED_LIMITS = Object.freeze({ maxSeries: 6, maxPoints: 40 });
const WORDS = Object.freeze({ total: 'Total', net: 'Number at the bar: net of its parts', incomplete: '* a part is missing', noShare: 'no share' });

/** One segment per part that is not 0, as [from, to] on the value axis: positive parts upwards, negative parts downwards. */
export function stackOf(values) {
  let up = 0; let down = 0;
  const segments = values.map((v) => {
    if (v === null || v === 0) return null;
    const from = v > 0 ? up : down;
    const to = plus(from, v);
    if (v > 0) up = to; else down = to;
    return { from, to };
  });
  return { segments, up, down, net: plus(up, down) };
}

function city(norm, o, env) {
  const title = o.title ?? (norm.empty ? 'Stacked bar chart' : norm.series.map((s) => s.name).join(', '));
  const mode = oneOf(FN, 'mode', o.mode, ['value', 'share'], 'value');
  const wanted = oneOf(FN, 'orientation', o.orientation, ['auto', 'vertical', 'horizontal'], 'auto');
  const words = wordsOption(FN, o.words, WORDS);
  const labels = flag(FN, 'labels', o.labels, true);
  const width = ruler(FN, o, env);
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const pct = shareFormat(FN, o);
  const share = mode === 'share';
  const torn = o.incomplete ?? []; if (!Array.isArray(torn) || torn.some((c) => !norm.categories.includes(c))) fail(FN, `options.incomplete must be a list of names from data.categories, got ${JSON.stringify(o.incomplete)}`);
  let rows = norm.labels.map((name, i) => {
    const values = norm.series.map((s) => s.values[i]);
    values.forEach((v, k) => { if (share && v < 0) fail(FN, `data.series "${norm.series[k].name}" has a negative value (${v}) for "${name}": shares need parts of 0 or more. Use mode "value"`); });
    const known = values.filter((v) => v !== null);
    const partly = torn.includes(norm.categories[i]); const missing = values.length - known.length + (partly ? 1 : 0);
    const stack = stackOf(values);
    // a share needs every part; without one (or with nothing to divide) the bar stays empty
    const none = !known.length || (share && (missing > 0 || stack.up === 0));
    return { name, i, values, missing, partly, none, ...stack };
  });
  if (o.sort === 'desc' || o.sort === 'asc') rows = [...rows].sort((a, b) => a.none - b.none || (a.none ? 0 : (o.sort === 'asc' ? 1 : -1) * (a.net - b.net)) || a.name.localeCompare(b.name));
  else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(FN, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  const drawn = norm.empty ? [] : rows.filter((r) => !r.none);
  const n = rows.length;

  const star = (r) => (r.missing ? '*' : ''); // a warning, not a label: without it a bar that is not whole looks like a low one
  const sum = (r) => (share || !labels ? '' : fmt(r.net) + star(r));
  const widest = (text) => Math.max(0, ...drawn.map((r) => width(text(r))));
  const axisOf = (count) => (share ? { min: 0, max: 1, ticks: [0, 0.25, 0.5, 0.75, 1] } : niceAxis(Math.min(...drawn.map((r) => r.down)), Math.max(...drawn.map((r) => r.up)), { count }));
  const print = (ticks) => (share ? ticks.map((t) => `${t * 100}%`) : axisLabels(FN, o, ticks));

  const probe = sizeOption(FN, o, env, { width: 557, height: 240 }, { width: 200, height: 120 }).width;
  const column = norm.empty ? 44 : (probe - Math.max(44, Math.max(...print(axisOf(5).ticks).map(width)) + 10)) / Math.max(1, n); // the width that a column would have
  const vertical = wanted === 'vertical' || (wanted === 'auto' && bandLabels(norm.labels, column, width).fits && widest(sum) <= column - 4);
  const mixed = !share && rows.some((r) => r.up > 0 && r.down < 0);
  const notes = share ? [] : [...(mixed && labels ? [{ name: words.net }] : []), ...(drawn.some((r) => r.missing) ? [{ name: words.incomplete }] : [])];
  const items = (id) => [...(flag(FN, 'legend', o.legend, true) ? norm.series.map((s, k) => ({ name: s.name, key: swatch(id, SLOTS[k]) })) : []), ...notes];
  const legendHeight = legend(items(''), { width: probe, text: width }).height;
  const { width: W, height: H } = sizeOption(FN, o, env, { width: 557, height: vertical ? 220 + legendHeight : legendHeight + n * 26 + 24 }, { width: 200, height: 120 });
  const empty = norm.empty;
  const lift = vertical && drawn.some((r) => r.missing) ? 9 * (Math.ceil((width('*') + 1) / column) - 1) : 0; // over columns narrower than an asterisk those of neighbours stand one above the other
  if (!empty) needHeight(FN, H, legendHeight + (vertical ? 78 + lift : 28 + n * 10), vertical ? 'the legend and the columns' : `the legend and ${n} bars`);
  // the plot: columns get their value axis on the left, bars their names
  const nameWidth = vertical ? 0 : Math.min(Math.max(0, ...rows.map((r) => width(r.name))) + 8, W * 0.38);
  const total = vertical || W - nameWidth - widest(sum) - 6 >= W * 0.3 ? (r) => sum(r) || star(r) : star; // totals that would leave the bars no room are left to the tooltip and the table
  const totalWidth = widest(total);
  const y0 = legendHeight + (vertical && totalWidth ? 16 + lift : 6);
  const y1 = H - 22;
  const plot = (texts) => { const ends = overhang(texts, width); return vertical ? [Math.max(0, ...texts.map(width)) + 8, W - 2] : [Math.max(nameWidth, ends[0]), W - Math.max(totalWidth && totalWidth + 6, ends[1])]; };
  const upright = Math.max(2, Math.min(5, Math.floor((y1 - y0) / 16)));
  const { axis, ticks } = empty ? { axis: null, ticks: [] } : vertical ? { axis: axisOf(upright), ticks: print(axisOf(upright).ticks) } : spacedAxis(Math.max(2, Math.min(5, Math.floor(W / 90))), axisOf, print, plot, width);
  const [x0, x1] = plot(ticks);
  const at = (v) => { const t = (v - axis.min) / (axis.max - axis.min); return vertical ? y1 - t * (y1 - y0) : x0 + t * (x1 - x0); };
  const band = (vertical ? x1 - x0 : y1 - y0) / Math.max(1, n);
  const thick = Math.min(band * 0.6, vertical ? 48 : 20);
  const names = bandLabels(rows.map((r) => r.name), band, width);
  const columns = rows.map((r, k) => ({ x: x0 + band * (k + 0.5), y: empty || r.none ? Infinity : at(r.up) })); // a wide total may stand over a lower neighbour, not on a higher one
  const value = (r, k) => (r.values[k] === null ? '–' : share ? `${r.none ? '–' : pct(r.values[k], r.up)} (${fmt(r.values[k])})` : fmt(r.values[k]));

  const points = [];
  const body = (id) => {
    let s = textures(id, norm.series.map((_, k) => SLOTS[k].texture)) + legend(items(id), { width: W, text: width }).svg;
    // The sign of a column without parts: only where it does not run into the next one. Totals drawn later keep clear of it and of each other.
    const dash = (width('–') + 3) / 2; const taken = !vertical || band < 2 * dash ? [] : rows.map((r, k) => ({ none: r.none, from: x0 + band * (k + 0.5) - dash, to: x0 + band * (k + 0.5) + dash, y: at(0) - 9 })).filter((t) => t.none);
    const over = (r, k, text) => { const half = width(text) / 2; const x = Math.min(Math.max(x0 + band * (k + 0.5), x0 - 4 + half), W - half); return { k, text, x, y: at(r.up) - 8, from: x - half, to: x + half }; };
    const stars = []; if (vertical) rows.forEach((r, k) => { if (r.none || !star(r)) return; const t = over(r, k, star(r)); for (let o; (o = stars.find((q) => t.from < q.to + 1 && Math.abs(t.y - q.y) < 8.9)); ) t.y = o.y - 9; stars.push(t); }); // their places first: no number of another column takes one
    s += grid(axis, ticks, vertical ? { at, vertical, from: x0, to: x1, labelAt: x0 - 6 } : { at, vertical, from: y0, to: y1, labelAt: y1 + 12 });
    rows.forEach((r, k) => {
      const mid = (vertical ? x0 : y0) + band * (k + 0.5);
      if (!vertical) s += label(x0 - 8, mid, fitText(r.name, nameWidth - 8, width), { cls: 'kcx__cat', anchor: 'end', full: r.name });
      else s += names.draw(k, r.name, mid, y1 + 13, W);
      if (r.none) { if (!vertical) s += axis.max > 0 ? label(at(0) + 5, mid, '–') : label(at(0) - 5, mid, '–', { anchor: 'end' }); else if (band >= 2 * dash) s += label(mid, at(0) - 9, '–', { anchor: 'middle' }); return; }
      const scale = share ? 1 / r.up : 1;
      r.segments.forEach((g, j) => {
        if (!g) return;
        let a = at(g.from * scale); const b = at(g.to * scale);
        const away = Math.sign(b - a);
        const size = Math.abs(b - a);
        if (g.from !== 0) a += away * Math.min(2, Math.max(0, size - 1)); // 2 px of surface between parts that touch
        const len = Math.max(Math.abs(b - a), 0.5);
        const lo = Math.min(a, b);
        const text = share ? pct(r.values[j], r.up) : fmt(r.values[j]);
        const room = vertical ? width(text) <= thick - 4 && len >= 14 : width(text) <= len - 6 && thick >= 13;
        s += `<g${markStyle(SLOTS[j])}>${mark(id, SLOTS[j], vertical ? box(mid - thick / 2, lo, thick, len) : box(lo, mid - thick / 2, len, thick))}` +
          (labels && room ? label(vertical ? mid : lo + len / 2, vertical ? lo + len / 2 : mid, text, { cls: 'kcx__on', anchor: 'middle' }) : '') + '</g>';
      });
      if (total(r) && vertical) { // a total that would touch the axis or the edge moves in; one that would touch another total or a column is left to the tooltip and the table, all but its asterisk
        let t = over(r, k, total(r));
        if (t.from < x0 - 4.01 || [...taken, ...stars].some((o) => o.k !== k && t.from < o.to + 4 && t.to > o.from - 4 && Math.abs(t.y - o.y) < 12) || columns.some((c, j) => j !== k && c.y < t.y + 5 && t.to > c.x - thick / 2 - 1 && t.from < c.x + thick / 2 + 1)) t = stars.find((o) => o.k === k);
        if (t) { s += label(t.x, t.y, t.text, { cls: 'kcx__val', anchor: 'middle' }); taken.push(t); }
      } else if (total(r)) s += label(at(r.up) + 5, mid, total(r), { cls: 'kcx__val' });
    });
    return s + `<path class='kcx__zero' d='${vertical ? `M${x0} ${at(0)}H${x1}` : `M${at(0)} ${y0}V${y1}`}'/>`;
  };
  if (!empty) {
    rows.forEach((r, k) => {
      const mid = (vertical ? x0 : y0) + band * (k + 0.5);
      const lo = at(share ? (r.none ? 0 : 1) : r.up); const hi = at(share ? 0 : r.down);
      points.push({ index: r.i, x: vertical ? mid : (lo + hi) / 2, y: vertical ? (lo + hi) / 2 : mid, w: vertical ? thick : Math.abs(lo - hi), h: vertical ? Math.abs(lo - hi) : thick, title: r.name,
        rows: [...norm.series.map((q, j) => ({ name: q.name, value: value(r, j), color: colorOf(SLOTS[j]) })), ...(r.values.some((v) => v !== null) ? [{ name: words.total + (r.missing ? '*' : ''), value: fmt(r.net), color: 'transparent' }] : [])] });
    });
  }
  // text alternative: every part and the total; the total of a bar with a part that is null is not known, that of an incomplete one says so
  const sums = norm.labels.map((_, i) => { const r = rows.find((q) => q.i === i); return r.values.includes(null) ? null : r.partly ? { valueOf: () => r.net } : r.net; });
  const say = (v) => (typeof v === 'object' ? `${fmt(v.valueOf())} (${words.incomplete.replace(/^\*\s*/, '')})` : fmt(v));
  const withTotal = { ...norm, series: [...norm.series, { name: words.total, values: sums }] };
  const shares = { ...norm, series: norm.series.map((s, k) => ({ name: s.name, values: norm.labels.map((_, i) => { const r = rows.find((q) => q.i === i); return r.values[k] === null || (r.none && n > 24) ? null : { x: r.values[k], total: r.none ? 0 : r.up, valueOf() { return this.x / (this.total || 1); } }; }) })) };
  return drawing({ fn: FN, chart: 'stacked-bar', title, W, H, o, env, points, empty, seed: [norm.categories, norm.series], body,
    desc: empty ? '' : share ? describeSeries(shares, (v) => (v.total ? pct(v.x, v.total) : `${fmt(v.x)} (${words.noShare})`)) : describeSeries(withTotal, say),
    table: o.table ? srTable(withTotal, say, title) : '', attrs: ` data-kc-orientation='${vertical ? 'vertical' : 'horizontal'}'` });
}

/** One drawing, two looks: "plain" takes its colours, type and text sizes from plain-css.mjs. */
export const STACKED_STYLES = { city, plain: city };
function build(data, options, env = {}) {
  const o = options ?? {};
  const style = pickStyle(FN, o, STACKED_STYLES, 'city');
  return STACKED_STYLES[style](seriesData(FN, data, STACKED_LIMITS), o, env);
}
/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderStackedBarChart = (data, options) => build(data, options).html;
export const mountStackedBarChart = (target, data, options) => mountChart('mountStackedBarChart', build, target, data, options);

export const EXAMPLE_STACKED_BAR = Object.freeze({
  data: { categories: ['Harbour Loop', 'North Quay', 'Lighthouse Line', 'Island Hopper'], series: [
    { name: 'Online', values: [412, 198, 96, 61] }, { name: 'Counter', values: [221, 205, 187, 142] }, { name: 'On board', values: [38, 44, 29, 57] }] },
  options: { style: 'city', title: 'Tickets sold in 2025 by route and sales channel, thousand', format: { decimals: 0 } },
});
