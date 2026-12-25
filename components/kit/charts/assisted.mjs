/**
 * Style "assisted" — the charts of the Assisted Report port (components/fidelity/assisted-report/charts.mjs, the
 * dependency-free rebuild of the source page's chart configuration) for any data:
 *   line chart   nice value axis, smoothed line, optional gradient area, markers with value labels or one marked last point
 *   bar chart    horizontal bars with the name on the left and the value at the bar's end, one bar accented
 *   sparkline    accent line over a fading area, no axes
 * options.surface is "dark" (the source's chart panels, default for line and sparkline) or "paper" (its light half,
 * default for bars). The scale, smoothing, pixel snapping and bar shapes are the port's own functions; the drawing
 * order below is the port's, so the source page's data gives the port's markup (examples/equivalence.mjs).
 *
 * Additions the source does not have: a missing value breaks the line, more than one series with a legend, label
 * thinning, negative bars, an empty state, a text alternative, keyboard access (core.mjs).
 */
import { COLORS, DARK, PAPER, niceScale, smoothPath, crisp, roundRectPath, fontString } from '../../fidelity/assisted-report/charts.mjs';
import { esc, r2, fail, sizeOption, numberFormat, describeSeries, srTable, shell, truncate, markId, sealIds, measureOption, colorsOption, oneOf, labelChars, highlightOption } from './core.mjs';
import { drawable, tidy } from './scale.mjs';

const LINE = 'renderLineChart';
const BAR = 'renderBarChart';
const SPARK = 'renderSparkline';

/** Colour sets. "dark": the page's chart panels; "paper": its light half (the accent becomes the page's deep green there). */
export const ASSISTED_SURFACES = Object.freeze({
  dark: { name: 'dark', pal: DARK, ink: '#f1f1f1', pointLabel: '#ababab', symbolStroke: '#030303', primary: COLORS.ACCENT, last: COLORS.ACCENT_HI, area: '43,255,136',
    series: ['#f1f1f1', COLORS.GREEN, '#ababab'], benchmark: '#ababab', bar: '#5e5e5e', highlight: COLORS.ACCENT },
  paper: { name: 'paper', pal: PAPER, ink: COLORS.NAVY, pointLabel: PAPER.label, symbolStroke: '#ffffff', primary: COLORS.GREEN, last: COLORS.GREEN, area: '18,183,106',
    series: [COLORS.NAVY, '#5c6270', '#9a9fa9'], benchmark: '#5c6270', bar: COLORS.NAVY, highlight: COLORS.GREEN },
});

/** The port's SVG text (central baseline), with an optional <title> for a shortened label. */
const text = (x, y, str, { size = 11, weight, fill, anchor = 'middle', opacity, full } = {}) =>
  `<text x="${r2(x)}" y="${r2(y)}" dominant-baseline="central" text-anchor="${anchor}" font-size="${size}"`
  + (weight ? ` font-weight="${weight}"` : '') + ` fill="${fill}"`
  + (opacity !== undefined && opacity < 1 ? ` opacity="${r2(opacity)}"` : '') + `>${esc(str)}${full ? `<title>${esc(full)}</title>` : ''}</text>`;

/** The clip rectangle the source animates for line series (grid rectangle grown by the line width). */
function clipRect(id, g, p, lw) {
  const x = g.gx - lw / 2, y = g.gy - lw / 2 - 2, w = (g.gw + lw) * p, h = g.gh + lw + 4;
  return { def: `<clipPath id="${id}c"><rect x="${r2(x)}" y="${r2(y - 20)}" width="${r2(Math.max(0, w))}" height="${r2(h + 40)}"/></clipPath>`, edge: x + w };
}
/** Markers and labels appear as the clip edge passes them. */
const popIn = (p, x, clip) => (p >= 1 ? 1 : clip.edge - x < 0 ? 0 : Math.min(1, (clip.edge - x) / 24));

/** Runs of neighbouring points: a missing value starts a new run. Points are [x, y, index]. */
function runsOf(pts) {
  const runs = [];
  for (const p of pts) { if (runs.at(-1)?.at(-1)[2] === p[2] - 1) runs.at(-1).push(p); else runs.push([p]); }
  return runs;
}
/** Line path of the runs; a value alone between two gaps is a 4 px stroke unless a marker shows it. */
const linePath = (runs, smooth, marked) => runs.map((run) => (run.length > 1 ? smoothPath(run, smooth) : marked ? '' : `M${r2(run[0][0] - 2)} ${r2(run[0][1])}h4`)).join('');

function padding(fn, value) {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) fail(fn, `options.padding must be an object { left, right, top, bottom } of CSS pixels, got ${JSON.stringify(value)}`);
  for (const [k, v] of Object.entries(value)) {
    if (!['left', 'right', 'top', 'bottom'].includes(k)) fail(fn, `options.padding.${k} is not a side; use left, right, top, bottom`);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 400) fail(fn, `options.padding.${k} must be a number of CSS pixels from 0 to 400, got ${JSON.stringify(v)}`);
  }
  return value;
}

/**
 * The port's niceScale, also for an axis shorter than 0.00001: the port reads the decimals of a step from its text, and
 * "2e-7" shows none, so its tick loop would stand still. Such an axis is laid out in a unit in which its length is about 1.
 */
function niceAxisOf(lo, hi, fixed = {}) {
  const span = (fixed.max ?? Math.max(0, hi)) - (fixed.min ?? Math.min(0, lo));
  if (!(span > 0 && span < 1e-5)) return niceScale(lo, hi, fixed);
  const unit = 10 ** Math.round(-Math.log10(span));
  const s = niceScale(lo * unit, hi * unit, Object.fromEntries(Object.entries(fixed).map(([k, v]) => [k, v * unit])));
  return { min: fixed.min ?? tidy(s.min / unit), max: fixed.max ?? tidy(s.max / unit), interval: tidy(s.interval / unit), ticks: s.ticks.map((t) => tidy(t / unit)) };
}

/**
 * Value axis: the port's niceScale (about five steps, the extent includes 0). options.axis { min, max } fixes an end.
 * An end that leaves no room for the data is refused: the tick loop would have nothing to step over.
 */
export function assistedAxis(fn, option, values) {
  const lo = Math.min(...values); const hi = Math.max(...values);
  if (option === undefined || option === null || option === 'nice') return niceAxisOf(lo, hi);
  if (typeof option !== 'object' || Array.isArray(option)) fail(fn, `options.axis must be "nice" or { min, max } in the "assisted" style, got ${JSON.stringify(option)}`);
  const fixed = {};
  for (const k of ['min', 'max']) {
    if (option[k] === undefined || option[k] === null) continue;
    if (typeof option[k] !== 'number' || !Number.isFinite(option[k]) || !drawable(option[k])) fail(fn, `options.axis.${k} must be a finite number that can be drawn, got ${JSON.stringify(option[k])}`);
    fixed[k] = option[k];
  }
  const from = fixed.min ?? Math.min(0, lo); const to = fixed.max ?? Math.max(0, hi);
  if (from >= to) fail(fn, `options.axis leaves no room for the values: the axis would run from ${from} to ${to}. Give a min below and a max above the data (${lo} to ${hi}), or leave one of them out`);
  if (to - from < Math.max(Math.abs(from), Math.abs(to)) * 1e-12) fail(fn, `options.axis: ${from} and ${to} are too close together for a scale between them`);
  return niceAxisOf(lo, hi, fixed);
}

/** Axis ticks print without trailing zeros ("$2B", "17.5%"), with the prefix, suffix and separators of options.format. */
function tickFormat(fn, o) {
  if (typeof o.format === 'function') return (t) => String(o.format(t));
  const byDecimals = new Map();
  return (t) => {
    const [s, exponent] = String(t).split('e');
    const d = exponent > 0 ? 0 : Math.min(6, (s.split('.')[1] ?? '').length);
    // a step below 0.000001 has no room in six decimals: "2e-7" instead of "0.000000" on every line
    if (exponent < 0) return numberFormat(fn, { ...o, format: { ...o.format, compact: false, decimals: d, suffix: `e${exponent}${o.format?.suffix ?? ''}` } })(Number(s));
    if (!byDecimals.has(d)) byDecimals.set(d, numberFormat(fn, { ...o, format: { ...o.format, decimals: d } }));
    return byDecimals.get(d)(t);
  };
}

const svgOpen = (W, H, label, desc) => `<svg class="ar-svg" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${desc ? `<desc>${esc(desc)}</desc>` : ''}`;
const COLOR_ROLES = ['series', 'benchmark', 'bar', 'highlight'];

// ------------------------------------------------------------------ line chart
export function assistedLine(norm, o, env) {
  const S = ASSISTED_SURFACES[oneOf(LINE, 'surface', o.surface, ['dark', 'paper'], 'dark')];
  const { width: W, height: H } = sizeOption(LINE, o, env, { width: 600, height: 300 }, { width: 220, height: 150 });
  const fmt = numberFormat(LINE, o, { decimals: 1 });
  const title = o.title ?? 'Line chart';
  const table = o.table ? srTable(norm, fmt, title) : '';
  const measure = measureOption(LINE, o, env);
  const colors = colorsOption(LINE, o.colors, COLOR_ROLES);
  const pad = padding(LINE, o.padding);
  const attrs = ` data-kc-surface='${S.name}'${norm.empty ? " data-empty='true'" : ''}`;
  const done = (svg, extra = {}) => ({ html: shell({ chart: 'line', style: 'assisted', rootClass: 'ar-root', title, canvas: svg, table, env, interactive: extra.points?.length > 0, attrs }), canvas: svg, width: W, height: H, points: [], hit: 'x', ...extra });
  if (norm.empty) return done(svgOpen(W, H, `${title}: no data`) + text(W / 2, H / 2, o.emptyText ?? 'No data', { size: 13, fill: S.pal.label }) + '</svg>');

  const id = markId(LINE, o, env, ['assisted-line', S.name, W, H, norm.categories, norm.series]);
  const pal = S.pal;
  const n = norm.labels.length;
  const primary = norm.series.find((s) => s.role === 'primary') ?? null;
  const scale = assistedAxis(LINE, o.axis, norm.series.flatMap((s) => s.values).filter((v) => v !== null));
  const tick = tickFormat(LINE, o);
  const font = fontString(11);
  const lh = measure('国', font) || 11; // the source's line height: the width of a full-width character
  const yLabels = scale.ticks.map(tick);
  const yw = Math.max(...yLabels.map((s) => measure(s, font)));
  if (o.area !== undefined && typeof o.area !== 'boolean') fail(LINE, `options.area must be true or false, got ${JSON.stringify(o.area)}`);
  if (o.markers !== undefined && typeof o.markers !== 'boolean') fail(LINE, `options.markers must be true or false in the "assisted" style, got ${JSON.stringify(o.markers)}`);
  const area = o.area ?? false;
  const markers = o.markers ?? n <= 8;
  const labels = oneOf(LINE, 'labels', o.labels === false ? 'none' : o.labels, ['all', 'last', 'none'], markers ? 'all' : 'last');
  const showLegend = o.legend ?? norm.series.length > 1;
  const maxChars = labelChars(LINE, o, 16);
  const lastOf = (s) => s.values.findLastIndex((v) => v !== null);
  const shown = norm.labels.map((l) => truncate(l, maxChars));
  // Room on the right for what is centred on the last point (category label, value label), unless the caller sets it.
  const endLabel = primary && labels !== 'none' && lastOf(primary) === n - 1 ? measure(fmt(primary.values[n - 1]), fontString(labels === 'last' ? 13 : 11, labels === 'last' ? 600 : 'normal')) : 0;
  const left = pad.left ?? 8;
  // (widths are measured in the layout font of the source and drawn in its text font: 12 % of slack covers the difference)
  const right = pad.right ?? Math.max(8, Math.ceil(Math.max(measure(shown[n - 1], font), endLabel) * 0.56) + 2);
  // Legend (more than one series): marks and names from the plot's left edge, on as many rows as they need.
  const legend = [];
  if (showLegend) {
    let x = left + yw + 8; let row = 0;
    for (const s of norm.series) {
      const name = truncate(s.name, 28);
      const w = measure(name, font) * 1.12;
      if (x > left + yw + 8 && x + 19 + w > W - 4) { x = left + yw + 8; row += 1; }
      legend.push({ s, name, x, y: 12 + row * 16 });
      x += 19 + w + 14;
    }
  }
  const top = pad.top ?? (labels === 'last' ? 32 : 24) + (legend.length ? legend.at(-1).y + 8 : 0);
  const bottom = pad.bottom ?? 8;
  const g = { gx: left + yw + 8, gy: top, gw: W - left - right - yw - 8, gh: H - top - bottom - lh - 8 };
  const { gx, gy, gw, gh } = g;
  const X = (i) => gx + (n > 1 ? i * gw / (n - 1) : gw / 2);
  const ypos = (v) => gy + gh - (v - scale.min) / (scale.max - scale.min) * gh;
  const step = o.categoryStep ?? Math.max(1, Math.ceil((Math.max(...shown.map((s) => measure(s, font))) + 8) / (n > 1 ? gw / (n - 1) : gw)));
  if (!Number.isInteger(step) || step < 1) fail(LINE, `options.categoryStep must be a whole number of 1 or more (label every n-th category), got ${JSON.stringify(o.categoryStep)}`);

  let extra = 0; let benches = 0;
  const own = colors.series === undefined ? [] : [colors.series].flat(); // options.colors.series: the primary line first
  const drawn = norm.series.map((s) => {
    const pts = s.values.map((v, i) => (v === null ? null : [X(i), ypos(v), i])).filter(Boolean);
    if (s === primary) return { s, pts, color: own[0] ?? S.primary, width: 2 };
    if (s.role === 'benchmark') return { s, pts, color: colors.benchmark ?? S.benchmark, width: 1.5, dash: benches++ ? '2 3' : '4 4' };
    extra += 1;
    return { s, pts, color: own[extra] ?? S.series[(extra - 1) % S.series.length], width: 2 };
  });
  const lead = drawn.find((d) => d.s === primary) ?? null;
  const smooth = area ? 0.35 : 0.3;
  const ownColor = lead && lead.color !== S.primary;

  const draw = (p, hover) => {
    let s = '';
    scale.ticks.forEach((t, i) => {
      s += `<path d="M${r2(gx)} ${crisp(ypos(t))}H${r2(gx + gw)}" stroke="${pal.split}" stroke-width="1" fill="none"/>`;
      s += text(gx - 8, ypos(t), yLabels[i], { fill: pal.axis, anchor: 'end' });
    });
    s += `<path d="M${r2(gx)} ${crisp(gy + gh)}H${r2(gx + gw)}" stroke="${pal.split}" stroke-width="1" fill="none"/>`;
    shown.forEach((c, i) => {
      if (i % step) return;
      // a label wider than the room left of the first point starts at the edge instead of being cut off
      const cut = X(i) - measure(c, font) / 2 < 1;
      s += text(cut ? 1 : X(i), gy + gh + 8 + lh / 2, c, { fill: pal.axis, anchor: cut ? 'start' : 'middle', full: c !== norm.labels[i] ? norm.labels[i] : undefined });
    });
    if (hover && hover.index !== undefined) s += `<path d="M${crisp(X(hover.index))} ${r2(gy)}V${r2(gy + gh)}" stroke="${pal.axis}" stroke-width="1" stroke-dasharray="4 4" fill="none"/>`;
    const clip = clipRect(id, g, p, 2);
    let defs = clip.def;
    let series = '';
    for (const d of drawn) {
      if (d === lead) continue;
      series += `<path d="${linePath(runsOf(d.pts), smooth, false)}" fill="none" stroke="${d.color}" stroke-width="${d.width}" stroke-linejoin="bevel"${d.dash ? ` stroke-dasharray="${d.dash}"` : ''}/>`;
    }
    if (lead) {
      const runs = runsOf(lead.pts);
      if (area) {
        const stop = (at, alpha) => (ownColor ? `<stop offset="${at}" stop-color="${lead.color}" stop-opacity="${alpha}"/>` : `<stop offset="${at}" stop-color="rgba(${S.area},${alpha})"/>`);
        defs += `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1">${stop(0, 0.38)}${stop(0.6, 0.08)}${stop(1, 0)}</linearGradient>`;
        const d = runs.filter((run) => run.length > 1).map((run) => `${smoothPath(run, smooth)}L${r2(run.at(-1)[0])} ${r2(gy + gh)}L${r2(run[0][0])} ${r2(gy + gh)}Z`).join('');
        if (d) series += `<path d="${d}" fill="url(#${id}g)" fill-opacity="0.7"/>`;
      }
      series += `<path d="${linePath(runs, smooth, markers)}" fill="none" stroke="${lead.color}" stroke-width="2" stroke-linejoin="bevel"/>`;
    }
    s += `<defs>${defs}</defs><g clip-path="url(#${id}c)">${series}</g>`;
    if (lead && (markers || labels === 'all')) {
      for (const [x, y, i] of lead.pts) {
        const k = popIn(p, x, clip);
        if (k <= 0) continue;
        if (markers) s += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(3.5 * k * (hover && hover.index === i ? 1.2 : 1))}" fill="${lead.color}" stroke="${S.symbolStroke}" stroke-width="2"/>`;
        // above the marker box including half its 2 px stroke, 5 px clear (the port's measurement of the source)
        if (labels === 'all') s += text(x, y - 3.5 - 1 - 5 - lh / 2, fmt(primary.values[i]), { fill: S.pointLabel, opacity: k });
      }
    }
    if (lead && labels === 'last' && lead.pts.length && p > 0) {
      const [x, y, i] = lead.pts.at(-1);
      s += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(4 * p)}" fill="${ownColor ? lead.color : S.last}" stroke="${S.symbolStroke}" stroke-width="2"/>`;
      s += text(x, y - 16, fmt(primary.values[i]), { size: 13, weight: 600, fill: S.ink, opacity: Math.min(1, p * 1.5) });
    }
    for (const item of legend) {
      const d = drawn.find((q) => q.s === item.s);
      s += `<path d="M${r2(item.x)} ${item.y}h14" stroke="${d.color}" stroke-width="${d.width}"${d.dash ? ` stroke-dasharray="${d.dash}"` : ''} fill="none"/>` + text(item.x + 19, item.y, item.name, { fill: pal.label, anchor: 'start', full: item.name !== d.s.name ? d.s.name : undefined });
    }
    return s;
  };

  const svg = sealIds(LINE, svgOpen(W, H, title, o.description ?? describeSeries(norm, fmt)) + draw(env?.progress ?? 1, env?.hover ?? null) + '</svg>');
  const points = norm.labels.map((label, i) => {
    const y = (primary && primary.values[i] !== null ? primary.values[i] : undefined) ?? norm.series.map((s) => s.values[i]).find((v) => v !== null);
    return y === undefined ? null : { index: i, hit: { index: i }, x: X(i), y: ypos(y), title: label,
      rows: drawn.map((d) => ({ name: d.s.name, value: d.s.values[i] === null ? '–' : fmt(d.s.values[i]), color: d.color, dashed: !!d.dash })) };
  }).filter(Boolean);
  return done(svg, { points, hoverPaint: true, duration: 2.2 });
}

// ------------------------------------------------------------------ bar chart (horizontal)
export function assistedBars(norm, o, env) {
  const orientation = o.orientation ?? 'horizontal';
  if (orientation !== 'horizontal') fail(BAR, `the "assisted" style draws horizontal bars only (its source has no plain column chart): leave options.orientation out or use "horizontal", got ${JSON.stringify(orientation)}. Style "city" draws columns`);
  const S = ASSISTED_SURFACES[oneOf(BAR, 'surface', o.surface, ['dark', 'paper'], 'paper')];
  const fmt = numberFormat(BAR, o, { decimals: 1 });
  const title = o.title ?? norm.series[0]?.name ?? 'Bar chart';
  const table = o.table ? srTable(norm, fmt, title) : '';
  const measure = measureOption(BAR, o, env);
  const colors = colorsOption(BAR, o.colors, COLOR_ROLES);
  let rows = norm.empty ? [] : norm.labels.map((label, i) => ({ label, value: norm.series[0].values[i], i }));
  // missing values keep their row and go last when the chart is sorted
  const order = (dir) => [...rows].sort((a, b) => (a.value === null) - (b.value === null) || dir * (a.value - b.value) || a.label.localeCompare(b.label));
  if (o.sort === 'desc') rows = order(-1); else if (o.sort === 'asc') rows = order(1);
  else if (o.sort !== undefined && o.sort !== false && o.sort !== 'none') fail(BAR, `options.sort must be "desc", "asc" or false, got ${JSON.stringify(o.sort)}`);
  const { width: W, height: H } = sizeOption(BAR, o, env, { width: 600, height: Math.max(100, rows.length * 48 + 16) }, { width: 200, height: 60 });
  const attrs = ` data-kc-orientation='horizontal' data-kc-surface='${S.name}'${rows.some((r) => r.value !== null) ? '' : " data-empty='true'"}`;
  const done = (svg, extra = {}) => ({ html: shell({ chart: 'bar', style: 'assisted', rootClass: 'ar-root', title, canvas: svg, table, env, interactive: extra.points?.length > 0, attrs }), canvas: svg, width: W, height: H, points: [], hit: 'xy', hitRadius: 40, ...extra });
  if (!rows.some((r) => r.value !== null)) return done(svgOpen(W, H, `${title}: no data`) + text(W / 2, H / 2, o.emptyText ?? 'No data', { size: 13, fill: S.pal.label }) + '</svg>');

  const values = rows.filter((r) => r.value !== null).map((r) => r.value);
  const scale = niceAxisOf(Math.min(0, ...values), Math.max(0, ...values));
  const nameFont = fontString(13, 500);
  const valueFont = fontString(13, 600);
  // names: as wide as the longest, at most 45 % of the chart; longer ones end in an ellipsis and keep the full text in <title>
  const names = rows.map((r) => { let name = r.label; while (name.length > 4 && measure(name, nameFont) > W * 0.45) name = truncate(name, name.length - 1); return name; });
  const lw = Math.max(...names.map((name) => measure(name, nameFont)));
  const vw = Math.max(...values.map((v) => measure(fmt(v), valueFont)));
  const negative = values.some((v) => v < 0);
  const gx = 8 + lw + 8, gy = 8, gw = W - 8 - Math.max(48, vw + 5) - lw - 8, gh = H - 16;
  const band = gh / rows.length;
  const bh = Math.min(26, Math.max(4, band - 8));
  const span = scale.max - scale.min;
  const zero = gx + (0 - scale.min) / span * gw;
  const top = values.reduce((a, b) => Math.max(a, b));
  const marked = o.highlight === undefined || o.highlight === null || o.highlight === 'max' ? rows.find((r) => r.value === top)?.label : o.highlight === 'none' ? null : highlightOption(BAR, o.highlight, norm.labels);
  const bars = rows.map((r, k) => ({ r, k, name: names[k], cy: gy + gh - (rows.length - 1 - k + 0.5) * band, len: r.value === null ? 0 : (r.value - scale.min) / span * gw - (zero - gx),
    color: r.label === marked ? colors.highlight ?? S.highlight : colors.bar ?? S.bar }));

  const draw = (p, hover) => {
    let s = '';
    if (hover && hover.index !== undefined && bars[hover.index]) s += `<path d="M${r2(gx)} ${crisp(bars[hover.index].cy)}H${r2(gx + gw)}" stroke="${S.pal.axis}" stroke-width="1" stroke-dasharray="4 4" fill="none"/>`;
    if (negative) s += `<path d="M${crisp(zero)} ${r2(gy)}V${r2(gy + gh)}" stroke="${S.pal.split}" stroke-width="1" fill="none"/>`;
    for (const b of [...bars].reverse()) { // bottom row first, as the source draws its ascending list
      s += text(gx - 8, b.cy, b.name, { size: 13, weight: 500, fill: S.ink, anchor: 'end', full: b.name !== b.r.label ? b.r.label : undefined });
      if (b.r.value === null) { s += text(zero + 5, b.cy, '–', { size: 13, fill: S.pal.axis, anchor: 'start' }); continue; }
      const w = b.len * p;
      const hot = hover && hover.index === b.k ? ' fill-opacity="0.9"' : '';
      if (w >= 0) {
        s += `<path d="${roundRectPath(zero, b.cy - bh / 2, w, bh, [0, 2, 2, 0])}" fill="${b.color}"${hot}/>`;
        if (w > 0 || b.r.value === 0) s += text(zero + w + 5, b.cy, fmt(b.r.value), { size: 13, weight: 600, fill: S.ink, anchor: 'start' });
      } else {
        s += `<path d="${roundRectPath(zero + w, b.cy - bh / 2, -w, bh, [2, 0, 0, 2])}" fill="${b.color}"${hot}/>`;
        s += text(zero + 5, b.cy, fmt(b.r.value), { size: 13, weight: 600, fill: S.ink, anchor: 'start' });
      }
    }
    return s;
  };
  const svg = svgOpen(W, H, title, o.description ?? describeSeries(norm, fmt)) + draw(env?.progress ?? 1, env?.hover ?? null) + '</svg>';
  const points = bars.filter((b) => b.r.value !== null).map((b) => ({ index: b.r.i, hit: { index: b.k }, x: zero + b.len / 2, y: b.cy, w: Math.abs(b.len), h: bh, title: b.r.label,
    rows: [{ name: norm.series[0].name, value: fmt(b.r.value), color: b.color }] }));
  return done(svg, { points, hoverPaint: true, duration: 2.2 });
}

// ------------------------------------------------------------------ sparkline
export function assistedSpark(norm, o, env) {
  const S = ASSISTED_SURFACES[oneOf(SPARK, 'surface', o.surface, ['dark', 'paper'], 'dark')];
  const { width: W, height: H } = sizeOption(SPARK, o, env?.mounted && o.fluid ? env : null, { width: 300, height: 42 }, { width: 24, height: 12 });
  const fmt = numberFormat(SPARK, o, { decimals: 1 });
  const colors = colorsOption(SPARK, o.colors, ['line']);
  const s = norm.series[0];
  const name = o.title ?? s?.name ?? 'Trend';
  const attrs = ` data-kc-surface='${S.name}'${norm.empty ? " data-empty='true'" : ''}${o.fluid ? " data-kc-fluid='true'" : ''}`;
  const done = (svg) => ({ html: shell({ chart: 'sparkline', style: 'assisted', rootClass: 'ar-root', title: name, canvas: svg, env, attrs }), canvas: svg, width: W, height: H, points: [], responsive: !!o.fluid, duration: 1.8 });
  if (norm.empty) return done(svgOpen(W, H, `${name}: no data`) + text(W / 2, H / 2, '–', { size: 13, fill: S.pal.label }) + '</svg>');
  const id = markId(SPARK, o, env, ['assisted-spark', S.name, W, H, norm.categories, s.values]);
  const idx = s.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
  const known = idx.map((i) => s.values[i]);
  const lo = Math.min(...known), hi = Math.max(...known);
  const min = lo * (lo < 0 ? 1.03 : 0.97), max = hi * (hi < 0 ? 0.99 : 1.01); // the source's 3 % and 1 % of room, also below zero
  const n = s.values.length;
  const g = { gx: 0, gy: 4, gw: W - 2, gh: H - 4 };
  const pts = idx.map((i) => [g.gx + (n > 1 ? i * g.gw / (n - 1) : g.gw / 2), g.gy + g.gh - (s.values[i] - min) / (max - min || 1) * g.gh, i]);
  const runs = runsOf(pts);
  const color = colors.line ?? S.primary;
  const own = color !== S.primary;
  const stop = (at, alpha) => (own ? `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>` : `<stop offset="${at}" stop-color="rgba(${S.area},${alpha})"/>`);
  const clip = clipRect(id, g, env?.progress ?? 1, 1.5);
  const line = linePath(runs, 0.25, false);
  const areaD = runs.filter((run) => run.length > 1).map((run) => `${smoothPath(run, 0.25)}L${r2(run.at(-1)[0])} ${r2(g.gy + g.gh)}L${r2(run[0][0])} ${r2(g.gy + g.gh)}Z`).join('');
  const at = (i) => norm.labels[i];
  const low = idx.reduce((a, b) => (s.values[b] < s.values[a] ? b : a));
  const peak = idx.reduce((a, b) => (s.values[b] >= s.values[a] ? b : a));
  const label = o.description ?? (idx.length === 1 ? `${name}, ${at(idx[0])}: ${fmt(s.values[idx[0]])}`
    : `${name}, ${at(idx[0])}–${at(idx.at(-1))}: ${fmt(s.values[idx[0]])} to ${fmt(s.values[idx.at(-1)])}, low ${fmt(s.values[low])} (${at(low)}), peak ${fmt(s.values[peak])} (${at(peak)})`);
  return done(sealIds(SPARK, svgOpen(W, H, label) +
    `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1">${stop(0, 0.25)}${stop(1, 0)}</linearGradient>${clip.def}</defs>` +
    `<g clip-path="url(#${id}c)">${areaD ? `<path d="${areaD}" fill="url(#${id}g)" fill-opacity="0.7"/>` : ''}<path d="${line}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="bevel"/></g></svg>`));
}
