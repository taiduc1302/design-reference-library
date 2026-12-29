/**
 * Donut chart — renderDonutChart(data, options) / mountDonutChart(target, data, options).
 *
 * data    { categories, series: [{ name, values: (number|null)[] }] } — one series of at most six parts of one whole.
 * Parts run clockwise from 12 o'clock in the order of the legend, which prints the share and the value of each part.
 * A missing part is not drawn and is said to be missing; the shares are then shares of the known total.
 */
import { fail, pickStyle, sizeOption, seriesData, numberFormat, mountChart, r2 } from './core.mjs';
import { plus } from './scale.mjs';
import { SLOTS, colorOf, markStyle, mark, box, textures, flag, wordsOption, ruler, fitText, label, shareFormat, plainTable, drawing } from './marks.mjs';

const FN = 'renderDonutChart';
export const DONUT_LIMITS = Object.freeze({ maxSeries: 1, maxPoints: 6 });
const WORDS = Object.freeze({ total: 'Total', known: 'Known total', share: 'Share', missing: 'no data' });
const TURN = 2 * Math.PI;

/** Angles of the parts, clockwise from 12 o'clock, as [from, to] in turns; a part that is 0 or missing has none. */
export function donutAngles(values) {
  const total = values.reduce((s, v) => s + (v ?? 0), 0);
  let at = 0;
  return values.map((v) => { if (!v || !total) return null; const from = at; at += v / total; return [from, at]; });
}

/** Ring segment between two angles (turns) with straight ends that leave `gap` px to the neighbour. */
function segment(cx, cy, r0, r1, from, to, gap) {
  const p = (r, t) => `${r2(cx + r * Math.sin(t * TURN))} ${r2(cy - r * Math.cos(t * TURN))}`;
  if (to - from > 0.99999) return `M${p(r1, 0)}A${r1} ${r1} 0 1 1 ${p(r1, 0.5)}A${r1} ${r1} 0 1 1 ${p(r1, 0)}ZM${p(r0, 0)}A${r0} ${r0} 0 1 0 ${p(r0, 0.5)}A${r0} ${r0} 0 1 0 ${p(r0, 0)}Z`;
  // the gap is the same width at both radii; a part too thin for it keeps a sliver of 1 px
  const cut = (r) => Math.min(gap / 2, Math.max(0, ((to - from) * TURN * r - 1) / 2)) / (TURN * r);
  const [a0, b0, a1, b1] = [from + cut(r0), to - cut(r0), from + cut(r1), to - cut(r1)];
  const large = b1 - a1 > 0.5 ? 1 : 0;
  return `M${p(r1, a1)}A${r1} ${r1} 0 ${large} 1 ${p(r1, b1)}L${p(r0, b0)}A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z`;
}

function city(norm, o, env) {
  const s = norm.series[0];
  const title = o.title ?? s?.name ?? 'Donut chart';
  const words = wordsOption(FN, o.words, WORDS);
  const labels = flag(FN, 'labels', o.labels, true);
  const width = ruler(FN, o, env);
  const fmt = numberFormat(FN, o, { decimals: 1 });
  const pct = shareFormat(FN, o);
  let parts = norm.empty ? [] : norm.labels.map((name, i) => {
    const v = s.values[i];
    if (v < 0) fail(FN, `data.series[0].values[${i}] is negative (${v}, "${name}"): the parts of a whole are 0 or more. Use a bar chart`);
    return { name, i, v, slot: SLOTS[i] }; // the colour belongs to the category, not to its place after sorting
  });
  if (o.sort === 'desc' || o.sort === 'asc') parts = [...parts].sort((a, b) => (a.v === null) - (b.v === null) || (o.sort === 'asc' ? a.v - b.v : b.v - a.v) || a.name.localeCompare(b.name));
  else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(FN, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  const total = parts.reduce((sum, p) => plus(sum, p.v ?? 0), 0);
  const missing = parts.filter((p) => p.v === null).length;
  const share = (p) => (p.v === null ? '–' : total ? pct(p.v, total) : '–');
  const angles = donutAngles(parts.map((p) => p.v));

  const n = parts.length;
  const probe = sizeOption(FN, o, env, { width: 420, height: 200 }, { width: 180, height: 120 }).width;
  const values = parts.map((p) => (p.v === null ? words.missing : fmt(p.v)));
  const valueWidth = Math.max(0, ...values.map(width));
  const shareWidth = Math.max(0, ...parts.map((p) => width.bold(share(p))));
  const listNeed = Math.max(140, ...parts.map((p) => 16 + width(p.name) + 16 + shareWidth + 14 + valueWidth));
  // the legend stands beside the ring while its names fit there (or the container is wide anyway), otherwise below it
  const beside = probe >= Math.min(480, 206 + listNeed);
  const listHeight = n * 22;
  const { width: W, height: H } = sizeOption(FN, o, env, { width: 420, height: beside ? Math.max(188, listHeight + 8) : 188 + 12 + listHeight }, { width: 180, height: 120 });
  const D = Math.min(180, W - 4, beside ? H - 8 : H - listHeight - 20);
  if (D < 60) fail(FN, `options.height ${H} leaves no room for the ring above its ${n} legend rows; give at least ${listHeight + 88} or leave it out`);
  const R = D / 2; const hole = R * 0.62;
  const cx = beside ? R + 2 : W / 2;
  const cy = beside ? H / 2 : R + 4;
  const lx = beside ? D + 24 : 2;
  const ly = beside ? cy - listHeight / 2 : D + 16;
  const listWidth = Math.min(W - lx - 2, listNeed);
  const printed = listWidth - 40 - shareWidth - valueWidth >= 30; // values that would leave the names no room are left to the tooltip and the text alternative

  const mids = angles.map((a) => (a ? (a[0] + a[1]) / 2 : null));
  const points = [];
  if (total) parts.forEach((p, k) => { if (mids[k] === null) return; const r = (R + hole) / 2; points.push({ index: p.i, k, x: cx + r * Math.sin(mids[k] * TURN), y: cy - r * Math.cos(mids[k] * TURN), title: p.name,
    rows: [{ name: s.name, value: fmt(p.v), color: colorOf(p.slot) }, { name: words.share, value: share(p), color: 'transparent' }] }); });
  /** The part under a position: by angle on the ring, by row in the legend. */
  const pick = (x, y) => {
    const dist = Math.hypot(x - cx, y - cy);
    let k = -1;
    if (dist >= hole - 4 && dist <= R + 6) { const t = (Math.atan2(x - cx, cy - y) / TURN + 1) % 1; k = angles.findIndex((a) => a && t >= a[0] && t < a[1]); } else if (x >= lx && x <= lx + listWidth) k = Math.floor((y - ly) / 22);
    return points.findIndex((q) => q.k === k);
  };
  const body = (id) => {
    let out = textures(id, parts.map((p) => p.slot.texture));
    if (!total) out += `<circle class='kcx__track' cx='${r2(cx)}' cy='${r2(cy)}' r='${r2((R + hole) / 2)}' stroke-width='${r2(R - hole)}'/>`;
    parts.forEach((p, k) => {
      if (!angles[k]) return;
      const text = share(p);
      const arc = (angles[k][1] - angles[k][0]) * TURN * (R + hole) / 2;
      const along = Math.abs(Math.cos(mids[k] * TURN)) * width(text) + Math.abs(Math.sin(mids[k] * TURN)) * 12 + 3; // length of the part that its label takes
      const r = (R + hole) / 2;
      out += `<g${markStyle(p.slot)}>${mark(id, p.slot, segment(cx, cy, r2(hole), r2(R), ...angles[k], 2))}` +
        (labels && width(text) <= R - hole - 4 && arc >= Math.max(16, along) ? label(cx + r * Math.sin(mids[k] * TURN), cy - r * Math.cos(mids[k] * TURN), text, { cls: 'kcx__on', anchor: 'middle' }) : '') + '</g>';
    });
    const centre = o.centerLabel === undefined ? (missing ? words.known : words.total) : String(o.centerLabel ?? '');
    const room = hole * 2 - 12;
    out += label(cx, centre ? cy - 5 : cy, fitText(fmt(total), room * 0.62, width), { cls: 'kcx__big', anchor: 'middle', full: fmt(total) }) + (centre ? label(cx, cy + 13, fitText(centre, room, width), { anchor: 'middle', full: centre }) : '');
    parts.forEach((p, k) => {
      const y = ly + 22 * k + 11;
      const nameRoom = listWidth - 16 - 10 - shareWidth - (printed ? 14 + valueWidth : 0);
      out += `<g${markStyle(p.slot)}>${mark(id, p.slot, box(lx, y - 5, 10, 10))}</g>` + label(lx + 16, y, fitText(p.name, nameRoom, width), { cls: 'kcx__cat', full: p.name }) +
        label(lx + listWidth - (printed ? valueWidth + 14 : 0), y, share(p), { cls: 'kcx__strong', anchor: 'end' }) + (printed ? label(lx + listWidth, y, values[k], { anchor: 'end' }) : '');
    });
    return out;
  };
  const said = parts.map((p) => `${p.name}: ${p.v === null ? words.missing : `${fmt(p.v)}${total ? ` (${share(p)})` : ''}`}`).join('; ');
  return drawing({ fn: FN, chart: 'donut', title, W, H, o, env, points, empty: norm.empty, seed: [norm.categories, s?.values], body,
    desc: `${said}. ${missing ? words.known : words.total}: ${norm.empty ? '' : fmt(total)}.`, extra: { pick },
    table: o.table ? plainTable(title, ['', s?.name ?? '', words.share], parts.map((p) => [p.name, p.v === null ? '' : fmt(p.v), p.v === null ? '' : share(p)])) : '' });
}

/** One drawing, two looks: "plain" takes its colours, type and text sizes from plain-css.mjs. */
export const DONUT_STYLES = { city, plain: city };
function build(data, options, env = {}) {
  const o = options ?? {};
  const style = pickStyle(FN, o, DONUT_STYLES, 'city');
  if (Array.isArray(data?.series) && data.series.length > 1) fail(FN, `data.series has ${data.series.length} series; a donut shows the parts of one. Use the stacked bar chart with mode "share" to compare several wholes`);
  if (Array.isArray(data?.categories) && data.categories.length > DONUT_LIMITS.maxPoints) fail(FN, `data.categories has ${data.categories.length} parts; a donut shows at most ${DONUT_LIMITS.maxPoints}. Fold the smallest into "Other" or use a bar chart`);
  return DONUT_STYLES[style](seriesData(FN, data, DONUT_LIMITS), o, env);
}
/** @returns {string} markup (SVG in the kit root element). Pure: no DOM needed. */
export const renderDonutChart = (data, options) => build(data, options).html;
export const mountDonutChart = (target, data, options) => mountChart('mountDonutChart', build, target, data, options);

export const EXAMPLE_DONUT = Object.freeze({
  data: { categories: ['Harbour Loop', 'North Quay', 'Lighthouse Line', 'Other routes'], series: [{ name: 'Trips, thousand', values: [998, 646, 470, 821] }] },
  options: { style: 'city', title: 'Trips in 2025 by route, thousand', format: { decimals: 0, grouping: true } },
});
