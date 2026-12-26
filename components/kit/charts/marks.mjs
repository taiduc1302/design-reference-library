/**
 * Shared pieces of the chart types that the kit draws with its own code: stacked bars, donut, waterfall, calendar, bullet
 * and scatter. They use the kit's colour roles and, but for style "plain", the City text sizes; no port stands behind them, so no equality with a
 * source is claimed. Pure string builders, no DOM.
 */
import { esc, r2, fail, numberFormat, measureOption, markId, sealIds, shell, truncate, oneOf } from './core.mjs';
import { tidy } from './scale.mjs';
import { PLAIN_CSS, PLAIN_FONT } from './plain-css.mjs';

export const FONT = "400 10.67px 'Segoe UI', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/**
 * Colours of parts and series in fixed order: role, default, ink of a label on it (4.5:1 or more on the default).
 * The order keeps neighbours apart (red and orange never touch); 5 and 6 are greys of the report's ramp. A colour is
 * never the only sign: each slot also has a texture, and parts are drawn in the order of the legend.
 */
export const SLOTS = Object.freeze([
  { role: 'series-1', color: '#1874CA', ink: '#FFFFFF', texture: 0 },
  { role: 'series-2', color: '#4A9B9B', ink: '#000000', texture: 1 },
  { role: 'series-3', color: '#C75B5B', ink: '#000000', texture: 2 },
  { role: 'series-5', color: '#6A7E88', ink: '#000000', texture: 3 },
  { role: 'series-4', color: '#E67E22', ink: '#000000', texture: 4 },
  { role: 'series-6', color: '#A0B1BA', ink: '#000000', texture: 5 },
]);
export const colorOf = (slot) => `var(--kc-${slot.role}, ${slot.color})`;
/** style attribute of a group of marks: the fill and the ink of the labels on it (roles --kc-<name> and --kc-on-<name>). */
export const markStyle = (slot) => ` style='--kc-mark:${colorOf(slot)};--kc-on:var(--kc-on-${slot.role}, ${slot.ink ?? '#000000'})' data-kc-t='${slot.texture ?? 0}'`;

// Textures 1 to 5. Shown with options.patterns, and always in forced colours; there 0 is a solid mark and 'hollow' an outline.
const TILE = [null,
  ["width='6' height='6' patternTransform='rotate(45)'", "<path class='kcx__tex' d='M0 0V6'/>"],
  ["width='6' height='6' patternTransform='rotate(-45)'", "<path class='kcx__tex' d='M0 0V6'/>"],
  ["width='6' height='6'", "<circle class='kcx__dot' cx='1.5' cy='1.5' r='1.2'/><circle class='kcx__dot' cx='4.5' cy='4.5' r='1.2'/>"],
  ["width='7' height='7' patternTransform='rotate(45)'", "<path class='kcx__tex' d='M0 0V7M0 0H7'/>"],
  ["width='12' height='12' patternTransform='rotate(45)'", "<path class='kcx__tex' d='M0 0V12M3 0V12'/>"]];
export const textures = (id, used) => {
  const list = [...new Set(used)].filter((t) => TILE[t]);
  return list.length ? `<defs>${list.map((t) => `<pattern id='${id}-t${t}' patternUnits='userSpaceOnUse' ${TILE[t][0]}>${TILE[t][1]}</pattern>`).join('')}</defs>` : '';
};
/** A filled shape and, over it, the same shape filled with its texture. */
export const mark = (id, slot, d, extra = '') => `<path class='kcm' d='${d}'${extra}/>` + (TILE[slot.texture] ? `<path class='kcm-t' d='${d}' fill='url(#${id}-t${slot.texture})'/>` : '');
export const box = (x, y, w, h) => `M${r2(x)} ${r2(y)}h${r2(w)}v${r2(h)}h${r2(-w)}z`;

// ------------------------------------------------------------------ options
export function flag(fn, name, value, fallback) {
  const v = value ?? fallback;
  if (typeof v !== 'boolean') fail(fn, `options.${name} must be true or false, got ${JSON.stringify(v)}`);
  return v;
}
/** options.words: the few words a chart writes itself, for example { total: 'Gesamt' }. */
export function wordsOption(fn, value, defaults) {
  if (value === undefined || value === null) return defaults;
  if (typeof value !== 'object' || Array.isArray(value)) fail(fn, `options.words must be an object with ${Object.keys(defaults).join(', ')}, got ${JSON.stringify(value)}`);
  for (const [k, v] of Object.entries(value)) {
    if (!Object.hasOwn(defaults, k)) fail(fn, `options.words.${k} is not a word of this chart; use ${Object.keys(defaults).join(', ')}`);
    if (typeof v !== 'string' || !v.trim()) fail(fn, `options.words.${k} must be a non-empty string, got ${JSON.stringify(v)}`);
  }
  return { ...defaults, ...value };
}

/** Refuses a height given by the caller that leaves the marks no room (the default height always does). */
export function needHeight(fn, H, least, what) {
  if (H < least) fail(fn, `options.height ${H} is too small for ${what}; give at least ${Math.ceil(least)} or leave it out`);
}

// ------------------------------------------------------------------ text
/** Width of a text in the chart's label font: canvas when mounted, options.measure, or an estimate. */
export function ruler(fn, o, env) {
  const measure = measureOption(fn, o, env); const font = o.style === 'plain' ? PLAIN_FONT : FONT;
  return (text) => (text === '' ? 0 : measure(String(text), font));
}
/** The text cut to a width, with an ellipsis; at least two characters stay. */
export function fitText(text, room, width) {
  let out = text;
  while (out.length > 2 && width(out) > room) out = truncate(text, Math.min(out.length - 1, Math.max(2, Math.floor(out.length * room / width(out)) + 1)));
  return out;
}
export const label = (x, y, text, { cls = '', anchor = 'start', full } = {}) =>
  `<text${cls ? ` class='${cls}'` : ''} x='${r2(x)}' y='${r2(y)}' text-anchor='${anchor}'>${esc(text)}${full !== undefined && full !== text ? `<title>${esc(full)}</title>` : ''}</text>`;

const UNIT_SIZES = [1e12, 1e9, 1e6, 1e3, 1];
/** Axis labels: options.format with the decimals that the steps need, the same number on every line of one unit ("500M", "1.5B"); zero has neither sign nor decimals of its own. */
export function axisLabels(fn, o, ticks) {
  if (typeof o.format === 'function') return ticks.map((t) => String(o.format(t)));
  const step = Math.min(...ticks.filter((t) => t !== 0).map(Math.abs), Infinity);
  if (step < 1e-6) { // no room in six decimals: "2e-7"
    return ticks.map((t) => {
      const [m, e] = t === 0 ? ['0'] : t.toExponential().split('e');
      return numberFormat(fn, { ...o, format: { ...o.format, compact: false, decimals: Math.min(6, (m.split('.')[1] ?? '').length), suffix: `${e ? `e${e}` : ''}${o.format?.suffix ?? ''}` } })(Number(m));
    });
  }
  const unitOf = (t) => (o.format?.compact ? UNIT_SIZES.find((u) => Math.abs(t) >= u) ?? 1 : 1);
  const decimals = new Map();
  for (const t of ticks) {
    const s = String(tidy(t / unitOf(t)));
    decimals.set(unitOf(t), Math.min(6, Math.max(decimals.get(unitOf(t)) ?? 0, s.includes('e') ? 0 : (s.split('.')[1] ?? '').length)));
  }
  return ticks.map((t) => numberFormat(fn, { ...o, format: { ...o.format, decimals: decimals.get(unitOf(t)), ...(t === 0 ? { sign: false } : {}) } })(t));
}

/** x of total as a percentage. A part is never printed as 0 % or 100 % unless it is nothing or everything. */
export function shareFormat(fn, o) {
  const decimals = o.shareDecimals ?? 0;
  if (![0, 1, 2].includes(decimals)) fail(fn, `options.shareDecimals must be 0, 1 or 2, got ${JSON.stringify(o.shareDecimals)}`);
  const print = numberFormat(fn, { locale: o.locale, decimal: o.decimal, format: { decimals, suffix: '%' } });
  const least = 10 ** -decimals;
  return (x, total) => {
    const p = (x / total) * 100;
    const shown = Math.round(p / least + 1e-9) * least;
    if (x > 0 && shown < least / 2) return `<${print(least)}`;
    if (x < total && shown > 100 - least / 2) return `>${print(100 - least)}`;
    return print(p);
  };
}

/**
 * Legend rows from the left edge: items { name, key(x, y) → markup, w? } on as many rows as they need.
 * An item without a key is a note. Returns the markup and the height it takes.
 */
export function legend(items, { width: W, text: width, y = 0 }) {
  let x = 0; let row = 0;
  const out = [];
  for (const it of items) {
    const keyW = it.key ? (it.w ?? 10) + 5 : 0;
    const name = fitText(it.name, W - keyW - 2, width);
    const w = keyW + width(name);
    if (x > 0 && x + w > W - 1) { x = 0; row += 1; }
    const cy = y + 7 + row * 16;
    out.push((it.key ? it.key(x, cy) : '') + label(x + keyW, cy, name, { full: it.name }));
    x += w + 14;
  }
  return { svg: items.length ? `<g class='kcx__legend'>${out.join('')}</g>` : '', height: items.length ? (row + 1) * 16 + 6 : 0 };
}
export const swatch = (id, slot) => (x, y) => `<g${markStyle(slot)}>${mark(id, slot, box(x, y - 5, 10, 10))}</g>`;

/** Gridlines and axis labels of a value axis; `at` maps a value to a pixel; spans interrupts the lines ([from, to] pairs). The zero line is drawn by the chart on top. */
export function grid(axis, labels, { at, vertical, from, to, labelAt, spans = [[from, to]] }) {
  return axis.ticks.map((t, i) => (vertical
    ? `<path class='kcx__grid' d='${spans.map(([a, b]) => `M${r2(a)} ${r2(at(t))}H${r2(b)}`).join('')}'/>${label(labelAt, at(t), labels[i], { anchor: 'end' })}`
    : `<path class='kcx__grid' d='${spans.map(([a, b]) => `M${r2(at(t))} ${r2(a)}V${r2(b)}`).join('')}'/>${label(at(t), labelAt, labels[i], { anchor: 'middle' })}`)).join('');
}

/** Half of the first and of the last axis label: the room that a horizontal axis needs at its two ends. */
export const overhang = (labels, width) => (labels.length ? [width(labels[0]) / 2 + 1, width(labels.at(-1)) / 2 + 1] : [0, 0]);

/** Every k-th category label, cut to its slot: { every, text(label) }. */
export function bandLabels(labels, band, width) {
  const every = Math.max(1, Math.ceil(30 / band));
  const room = band * every - 4;
  return { every, text: (l) => fitText(l, room, width), fits: every === 1 && labels.every((l) => width(l) <= room) };
}

/** Visually hidden table for shapes that are not { categories, series }. */
export const plainTable = (caption, heads, rows) => `<div class='kc-sr'><table><caption>${esc(caption)}</caption><thead><tr>${heads.map((h) => `<th scope='col'>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope='row'>${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;

/**
 * The chart around its drawing. body(id) → SVG content. Returns the model that mountChart works with.
 * @param {{ fn: string, chart: string, title: string, W: number, H: number, desc: string, body: Function, o: object, env: object, table?: string, points?: object[], empty?: boolean, seed: any, extra?: object, attrs?: string }} c
 */
export function drawing({ fn, chart, title, W, H, desc, body, o, env, table = '', points = [], empty = false, seed, extra = {}, attrs = '' }) {
  const id = markId(fn, o, env, [chart, W, H, seed]);
  const patterns = flag(fn, 'patterns', o.patterns, false);
  const plain = o.style === 'plain'; const theme = plain ? ` data-theme='${oneOf(fn, 'theme', o.theme, ['light', 'dark', 'auto'], 'light')}'` : '';
  const svg = sealIds(fn, `<svg class='kcx kcx-${chart}' viewBox='0 0 ${r2(W)} ${r2(H)}' width='${r2(W)}' height='${r2(H)}' role='img' aria-label='${esc(empty ? `${title}: no data` : title)}'>${plain && !env?.mounted ? `<style>${PLAIN_CSS}</style>` : ''}${empty ? '' : `<desc>${esc(o.description ?? desc)}</desc>`}` +
    (empty ? label(W / 2, H / 2, o.emptyText ?? 'No data', { anchor: 'middle' }) : body(id)) + '</svg>');
  const live = empty ? [] : points;
  const html = shell({ chart, style: plain ? 'plain' : 'city', rootClass: plain ? '' : 'cty', title, canvas: svg, table: empty ? '' : table, env, interactive: live.length > 0, attrs: `${theme}${patterns ? " data-kc-patterns='true'" : ''}${empty ? " data-empty='true'" : ''}${attrs}` });
  return { html, canvas: svg, width: W, height: H, points: live, hit: 'xy', hitRadius: 40, ...extra };
}
