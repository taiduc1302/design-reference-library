/**
 * Chart kit core: input validation, number formats, text alternatives and the shared mount
 * (tooltips, keyboard, resize, reduced motion). No DOM access at module level: every render*
 * function in the kit is a pure string builder and works without a document.
 *
 * The drawing code and the look of each style live in components/fidelity/ (source-faithful ports of
 * Gus Bavia's MIT reports, see README.md "derivedFrom"); this file adds only what a reusable chart needs
 * around them.
 */

export class KitChartError extends TypeError {
  constructor(fn, message) { super(`${fn}: ${message}`); this.name = 'KitChartError'; }
}
export const fail = (fn, message) => { throw new KitChartError(fn, message); };

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const r2 = (v) => Math.round(v * 100) / 100;
const show = (v) => (typeof v === 'string' ? `"${v.length > 24 ? v.slice(0, 24) + '…' : v}"` : Array.isArray(v) ? 'an array' : v === null ? 'null' : typeof v === 'object' ? 'an object' : String(v));

// ------------------------------------------------------------------ options
export function pickStyle(fn, options, styles, fallback) {
  const style = options?.style ?? fallback;
  if (!Object.hasOwn(styles, style)) fail(fn, `options.style ${show(style)} is not available for this chart; use one of ${Object.keys(styles).map((s) => `"${s}"`).join(', ')}`);
  return style;
}

export function sizeOption(fn, options, env, def, min) {
  const dim = (key, d) => {
    const v = options?.[key];
    if (v === undefined || v === null || v === 'auto') return key === 'width' && env?.width ? Math.max(min.width, Math.floor(env.width)) : d;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) fail(fn, `options.${key} must be a positive number of CSS pixels (or omitted), got ${show(v)}`);
    return Math.max(min[key], v);
  };
  return { width: dim('width', def.width), height: dim('height', def.height) };
}

// ------------------------------------------------------------------ data shapes
export const ROLES = Object.freeze(['primary', 'benchmark', 'series']);
const isLabel = (c) => typeof c === 'string' || (typeof c === 'number' && Number.isFinite(c));

function numberOrNull(fn, v, path) {
  if (v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))) return null;
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(fn, `${path} must be a finite number or null (missing), got ${show(v)}`);
  return v;
}

/**
 * Series shape: { categories: (string|number)[], series: [{ name, values: (number|null)[], role? }] }.
 * Returns a normalised copy; an empty categories/series list is valid (the charts draw an empty state).
 */
export function seriesData(fn, data, { maxSeries = 8, maxPoints = 500, roles = ROLES } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(fn, `data must be an object like { categories: [...], series: [{ name, values: [...] }] }, got ${show(data)}`);
  const categories = data.categories ?? [];
  if (!Array.isArray(categories)) fail(fn, `data.categories must be an array of labels, got ${show(categories)}`);
  categories.forEach((c, i) => { if (!isLabel(c)) fail(fn, `data.categories[${i}] must be a string or a finite number, got ${show(c)}`); });
  if (categories.length > maxPoints) fail(fn, `data.categories has ${categories.length} entries; this chart draws at most ${maxPoints}. Aggregate the data (for example by week or month) first.`);
  const list = data.series ?? [];
  if (!Array.isArray(list)) fail(fn, `data.series must be an array of { name, values }, got ${show(list)}`);
  if (list.length > maxSeries) fail(fn, `data.series has ${list.length} series; this chart draws at most ${maxSeries}. Fold the smallest into "Other" or use several charts.`);
  let hasPrimary = list.some((s) => s?.role === 'primary');
  const series = list.map((s, i) => {
    if (!s || typeof s !== 'object') fail(fn, `data.series[${i}] must be an object { name, values }, got ${show(s)}`);
    if (typeof s.name !== 'string' || !s.name.trim()) fail(fn, `data.series[${i}].name must be a non-empty string, got ${show(s.name)}`);
    if (!Array.isArray(s.values)) fail(fn, `data.series[${i}].values ("${s.name}") must be an array, got ${show(s.values)}`);
    if (s.values.length !== categories.length) fail(fn, `data.series[${i}].values ("${s.name}") has ${s.values.length} values but data.categories has ${categories.length}`);
    if (s.role !== undefined && !roles.includes(s.role)) fail(fn, `data.series[${i}].role must be one of ${roles.map((x) => `"${x}"`).join(', ')}, got ${show(s.role)}`);
    let role = s.role;
    if (!role) { role = hasPrimary ? 'series' : 'primary'; hasPrimary = true; }
    return { name: s.name, role, values: s.values.map((v, j) => numberOrNull(fn, v, `data.series[${i}].values[${j}] ("${s.name}")`)) };
  });
  return { categories, labels: categories.map(String), series, empty: !categories.length || !series.length || series.every((s) => s.values.every((v) => v === null)) };
}

/** Matrix shape: { rows: string[], columns: string[], values: (number|null)[][] } (values[row][column]). */
export function matrixData(fn, data, { maxRows = 40, maxColumns = 24 } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(fn, `data must be an object like { rows: [...], columns: [...], values: [[...], ...] }, got ${show(data)}`);
  const rows = data.rows ?? [];
  const columns = data.columns ?? [];
  for (const [key, list, max] of [['rows', rows, maxRows], ['columns', columns, maxColumns]]) {
    if (!Array.isArray(list)) fail(fn, `data.${key} must be an array of labels, got ${show(list)}`);
    list.forEach((c, i) => { if (!isLabel(c)) fail(fn, `data.${key}[${i}] must be a string or a finite number, got ${show(c)}`); });
    if (list.length > max) fail(fn, `data.${key} has ${list.length} entries; this chart draws at most ${max}`);
  }
  const values = data.values ?? [];
  if (!Array.isArray(values) || values.length !== rows.length) fail(fn, `data.values must have one array per row (${rows.length}), got ${Array.isArray(values) ? values.length : show(values)}`);
  const out = values.map((row, i) => {
    if (!Array.isArray(row) || row.length !== columns.length) fail(fn, `data.values[${i}] ("${rows[i]}") must have one value per column (${columns.length}), got ${Array.isArray(row) ? row.length : show(row)}`);
    return row.map((v, j) => numberOrNull(fn, v, `data.values[${i}][${j}]`));
  });
  return { rows: rows.map(String), columns: columns.map(String), values: out, empty: !rows.length || !columns.length };
}

// ------------------------------------------------------------------ numbers
const SEPARATORS = new Map();
function separators(fn, locale) {
  if (!locale) return { decimal: '.', group: ',' };
  if (!SEPARATORS.has(locale)) {
    let parts;
    try { parts = new Intl.NumberFormat(locale).formatToParts(1234567.8); } catch { fail(fn, `options.locale ${show(locale)} is not a valid BCP 47 locale tag (for example "en", "pt-BR", "de-DE")`); }
    SEPARATORS.set(locale, { decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.', group: parts.find((p) => p.type === 'group')?.value ?? ',' });
  }
  return SEPARATORS.get(locale);
}

/**
 * Number format shared by every chart. options.locale picks the decimal and group separators;
 * options.decimal overrides the decimal separator; options.format = { decimals, prefix, suffix, compact,
 * sign, grouping } or a function (value) => string. Rounds half away from zero like DAX FORMAT; the sign
 * is that of the unrounded value (-0.04 prints "-0.0"), as in both source reports.
 */
export function numberFormat(fn, options = {}, defaults = {}) {
  const custom = options.format;
  if (typeof custom === 'function') return (v) => (v === null || v === undefined ? '' : String(custom(v)));
  if (custom !== undefined && (custom === null || typeof custom !== 'object')) fail(fn, `options.format must be an object { decimals, prefix, suffix, compact, sign, grouping } or a function, got ${show(custom)}`);
  const f = { decimals: 1, prefix: '', suffix: '', compact: false, sign: false, grouping: false, ...defaults, ...custom };
  if (!Number.isInteger(f.decimals) || f.decimals < 0 || f.decimals > 6) fail(fn, `options.format.decimals must be an integer from 0 to 6, got ${show(f.decimals)}`);
  const sep = { ...separators(fn, options.locale) };
  if (options.decimal !== undefined) {
    if (typeof options.decimal !== 'string' || options.decimal.length !== 1) fail(fn, `options.decimal must be one character such as "." or ",", got ${show(options.decimal)}`);
    sep.decimal = options.decimal;
    if (sep.group === sep.decimal) sep.group = sep.decimal === ',' ? '.' : ',';
  }
  const k = 10 ** f.decimals;
  return (value) => {
    if (value === null || value === undefined || Number.isNaN(value)) return '';
    let x = Math.abs(value);
    let unit = '';
    if (f.compact) {
      const u = x >= 1e12 ? [1e12, 'T'] : x >= 1e9 ? [1e9, 'B'] : x >= 1e6 ? [1e6, 'M'] : x >= 1e3 ? [1e3, 'K'] : null;
      if (u) { x /= u[0]; unit = u[1]; }
    }
    let [int, frac] = (Math.round(x * k + 1e-9) / k).toFixed(f.decimals).split('.');
    if (f.grouping) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, sep.group);
    return (value < 0 ? '-' : f.sign ? '+' : '') + f.prefix + int + (frac ? sep.decimal + frac : '') + unit + f.suffix;
  };
}

// ------------------------------------------------------------------ text
/** Width estimate for sans-serif UI text when no canvas is available (SSR) — Arial/Segoe-like advance widths. */
export function approxTextWidth(str, size = 11, weight = 400) {
  let em = 0;
  for (const ch of String(str)) {
    if (/[ijl.,:;'|!]/.test(ch)) em += 0.26;
    else if (/[ftrI\-()[\] ]/.test(ch)) em += 0.33;
    else if (/[mwMW%@—]/.test(ch)) em += 0.86;
    else if (/[A-Z]/.test(ch)) em += 0.66;
    else if (/[0-9$+−]/.test(ch)) em += 0.556;
    else em += 0.53;
  }
  return em * size * (weight >= 600 ? 1.05 : 1);
}
/** measure(str, cssFont) fallback with the signature the Assisted Report specs use. */
export const approxMeasure = (str, font) => {
  const m = /(\d+(?:\.\d+)?)px/.exec(font ?? '');
  return approxTextWidth(str, m ? Number(m[1]) : 11, /\b([6-9]00|bold)\b/.test(font ?? '') ? 700 : 400);
};
export const truncate = (label, max) => (label.length > max ? label.slice(0, Math.max(1, max - 1)).trimEnd() + '…' : label);

/** Generated description of a series chart (the text alternative next to role="img"). */
export function describeSeries(norm, fmt, { max = 24 } = {}) {
  if (norm.empty) return 'No data.';
  const line = (i) => `${norm.labels[i]}: ${norm.series.map((s) => `${norm.series.length > 1 ? s.name + ' ' : ''}${s.values[i] === null ? 'no data' : fmt(s.values[i])}`).join(', ')}`;
  const n = norm.labels.length;
  if (n <= max) return norm.labels.map((_, i) => line(i)).join('; ') + '.';
  const parts = norm.series.map((s) => {
    const idx = s.values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
    if (!idx.length) return `${s.name}: no data`;
    const lo = idx.reduce((a, b) => (s.values[b] < s.values[a] ? b : a));
    const hi = idx.reduce((a, b) => (s.values[b] > s.values[a] ? b : a));
    return `${s.name}: ${fmt(s.values[idx[0]])} (${norm.labels[idx[0]]}) to ${fmt(s.values[idx.at(-1)])} (${norm.labels[idx.at(-1)]}), low ${fmt(s.values[lo])} (${norm.labels[lo]}), high ${fmt(s.values[hi])} (${norm.labels[hi]})`;
  });
  return `${n} points. ${parts.join('. ')}.`;
}

/** Visually hidden data table (options.table: true) — the full data for assistive technology. */
export function srTable(norm, fmt, caption) {
  if (norm.empty) return '';
  return `<div class='kc-sr'><table><caption>${esc(caption)}</caption><thead><tr><th scope='col'></th>${norm.series.map((s) => `<th scope='col'>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>` +
    norm.labels.map((c, i) => `<tr><th scope='row'>${esc(c)}</th>${norm.series.map((s) => `<td>${s.values[i] === null ? '' : esc(fmt(s.values[i]))}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>';
}

/**
 * Root markup shared by every chart: <div class="kc kc--{style} {port root class}"> with the plot and the
 * optional hidden table. `env.mounted` adds the keyboard entry point (tabindex, group role, instructions).
 */
export function shell({ chart, style, rootClass = '', title, canvas, table = '', env, interactive = false, attrs = '' }) {
  const label = `${title}${interactive && env?.mounted ? '. Use the arrow keys to read the values; Escape closes the tooltip.' : ''}`;
  const group = interactive && env?.mounted ? ` tabindex='0' role='group' aria-roledescription='chart' aria-label='${esc(label)}'` : '';
  return `<div class='kc kc--${style}${rootClass ? ' ' + rootClass : ''}' data-kc='${chart}' data-kc-style='${style}'${attrs}>` +
    `<div class='kc__plot'${group}><div class='kc__canvas'>${canvas}</div></div>${table}</div>`;
}

// ------------------------------------------------------------------ mount
function canvasMeasure(doc) {
  let ctx = null;
  try { ctx = doc.createElement('canvas').getContext('2d'); } catch { ctx = null; }
  return ctx ? (str, font) => { ctx.font = font; return ctx.measureText(str).width; } : approxMeasure;
}

function setHtml(el, html) {
  const template = el.ownerDocument.createElement('template');
  template.innerHTML = html;
  el.replaceChildren(template.content);
}

const easeCubicOut = (k) => 1 - (1 - k) ** 3;

/**
 * Mount a chart built by `build(data, options, env)` → { html, canvas, width, height, points, hit, duration }.
 * Adds: pointer and keyboard tooltips (arrow keys, Home/End, Escape), a focus cursor, a polite live region,
 * responsive width (when options.width is not set), the style's entrance motion unless reduced motion is on.
 * Returns { update(data, options?), destroy() }.
 */
export function mountChart(fn, build, target, data, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') fail(fn, 'target must be a DOM element');
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  const mq = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const measure = canvasMeasure(doc);
  let state = { data, options: options ?? {} };
  let model = null;
  let active = -1;
  let progress = 1;
  let raf = 0;
  let lastWidth = 0;
  let viaKeyboard = false;
  const reduced = () => state.options.animate === false || !!mq?.matches;
  const env = () => ({ mounted: true, measure, width: target.clientWidth || undefined, reduce: reduced(), progress, hover: active >= 0 && model?.points?.[active] ? model.points[active].hit ?? { index: active } : null });
  const q = (sel) => target.querySelector(sel);

  function paintCanvas() {
    model = build(state.data, state.options, env());
    const canvas = q('.kc__canvas');
    if (canvas) setHtml(canvas, model.canvas);
  }
  function paint() {
    const hadFocus = doc.activeElement && target.contains(doc.activeElement);
    model = build(state.data, state.options, env());
    setHtml(target, model.html);
    const plot = q('.kc__plot');
    if (plot && model.points?.length) {
      const cursor = doc.createElement('div'); cursor.className = 'kc-cursor'; cursor.hidden = true; cursor.setAttribute('aria-hidden', 'true');
      const tip = doc.createElement('div'); tip.className = `kc-tip${model.tipClass ? ' ' + model.tipClass : ''}`; tip.setAttribute('aria-hidden', 'true');
      const live = doc.createElement('div'); live.className = 'kc-sr kc-live'; live.setAttribute('aria-live', 'polite');
      plot.append(cursor, tip, live);
      plot.setAttribute('data-kc-points', String(model.points.length));
    }
    if (hadFocus) plot?.focus?.({ preventScroll: true });
    lastWidth = target.clientWidth;
    if (active >= 0) show(Math.min(active, (model.points?.length ?? 0) - 1), false);
  }
  function animate() {
    win?.cancelAnimationFrame?.(raf);
    const duration = reduced() ? 0 : (model?.duration ?? 0);
    if (!duration || typeof win?.requestAnimationFrame !== 'function') { progress = 1; return; }
    const start = win.performance.now();
    const step = () => {
      progress = easeCubicOut(Math.min(1, (win.performance.now() - start) / (duration * 1000)));
      paintCanvas();
      if (progress < 1) raf = win.requestAnimationFrame(step); else progress = 1;
    };
    progress = 0;
    step();
  }

  function place(point) {
    const plot = q('.kc__plot');
    const canvas = q('.kc__canvas');
    const cursor = q('.kc-cursor');
    const tip = q('.kc-tip');
    if (!plot || !canvas || !tip) return;
    const pr = plot.getBoundingClientRect();
    let x; let y; let w = 0; let h = 0;
    const node = point.el ? canvas.querySelector(point.el) : null;
    if (node) {
      const b = node.getBoundingClientRect();
      x = b.left - pr.left + b.width / 2; y = b.top - pr.top + b.height / 2; w = b.width; h = b.height;
    } else {
      const cr = (canvas.querySelector('svg') ?? canvas).getBoundingClientRect();
      const kx = cr.width / model.width; const ky = cr.height / model.height;
      x = cr.left - pr.left + point.x * kx; y = cr.top - pr.top + point.y * ky; w = (point.w ?? 0) * kx; h = (point.h ?? 0) * ky;
    }
    if (cursor) {
      cursor.hidden = false;
      const cw = Math.max(w + 6, 16); const ch = Math.max(h + 6, 16);
      cursor.style.cssText = `left:${r2(x - cw / 2)}px;top:${r2(y - ch / 2)}px;width:${r2(cw)}px;height:${r2(ch)}px;border-radius:${w || h ? 4 : 999}px`;
    }
    const tw = tip.offsetWidth; const th = tip.offsetHeight;
    let tx = x + Math.max(w / 2, 8) + 8; let ty = y - th - 8;
    if (tx + tw > pr.width) tx = x - Math.max(w / 2, 8) - 8 - tw;
    tx = Math.max(0, Math.min(tx, pr.width - tw));
    if (ty < 0) ty = Math.min(y + Math.max(h / 2, 8) + 8, Math.max(0, pr.height - th));
    tip.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
  }
  function show(index, announce) {
    const point = model?.points?.[index];
    const tip = q('.kc-tip');
    if (!point || !tip) return;
    const changed = index !== active;
    active = index;
    if (changed && model.hoverPaint && progress >= 1) paintCanvas();
    tip.replaceChildren();
    const head = doc.createElement('div'); head.className = 'kc-tip__head'; head.textContent = point.title;
    tip.append(head);
    for (const row of point.rows ?? []) {
      const line = doc.createElement('div'); line.className = 'kc-tip__row';
      const dot = doc.createElement('span'); dot.className = 'kc-tip__dot'; if (row.color) dot.style.setProperty('--kc-dot', row.color); if (row.dashed) dot.dataset.dashed = 'true';
      const name = doc.createElement('span'); name.className = 'kc-tip__name'; name.textContent = row.name;
      const value = doc.createElement('b'); value.className = 'kc-tip__value'; value.textContent = row.value;
      line.append(dot, name, value); tip.append(line);
    }
    tip.dataset.on = 'true';
    place(point);
    if (announce) { const live = q('.kc-live'); if (live) live.textContent = `${point.title}${(point.rows ?? []).length ? ': ' + point.rows.map((r) => `${r.name} ${r.value}`).join(', ') : ''}`; }
  }
  function hide() {
    const was = active;
    active = -1;
    const tip = q('.kc-tip'); if (tip) delete tip.dataset.on;
    const cursor = q('.kc-cursor'); if (cursor) cursor.hidden = true;
    if (was >= 0 && model?.hoverPaint && progress >= 1) paintCanvas();
  }
  function nearest(ev) {
    const canvas = q('.kc__canvas');
    if (!canvas || !model?.points?.length) return -1;
    const htmlPoints = model.points[0].el;
    if (htmlPoints) {
      const node = ev.target.closest?.('[data-kc-i]');
      return node && canvas.contains(node) ? Number(node.getAttribute('data-kc-i')) : -1;
    }
    const cr = (canvas.querySelector('svg') ?? canvas).getBoundingClientRect();
    const x = (ev.clientX - cr.left) * (model.width / cr.width);
    const y = (ev.clientY - cr.top) * (model.height / cr.height);
    if (x < -8 || y < -8 || x > model.width + 8 || y > model.height + 8) return -1;
    let best = -1; let bestD = Infinity;
    model.points.forEach((p, i) => {
      const inside = p.w && p.h && Math.abs(x - p.x) <= p.w / 2 && Math.abs(y - p.y) <= p.h / 2;
      const d = model.hit === 'x' ? Math.abs(p.x - x) : inside ? 0 : Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    return model.hit === 'x' || bestD <= (model.hitRadius ?? 28) ? best : -1;
  }

  const onMove = (ev) => { if (viaKeyboard && ev.movementX === 0 && ev.movementY === 0) return; viaKeyboard = false; const i = nearest(ev); if (i < 0) hide(); else if (i !== active) show(i, false); };
  const onLeave = () => { if (!viaKeyboard) hide(); };
  const onKey = (ev) => {
    const plot = ev.target.closest?.('.kc__plot');
    const n = model?.points?.length ?? 0;
    if (!plot || !n) return;
    let next = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') next = active < 0 ? 0 : Math.min(n - 1, active + 1);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') next = active < 0 ? n - 1 : Math.max(0, active - 1);
    else if (ev.key === 'Home') next = 0;
    else if (ev.key === 'End') next = n - 1;
    else if (ev.key === 'Escape' && active >= 0) { hide(); ev.preventDefault(); return; }
    if (next === null) return;
    ev.preventDefault();
    viaKeyboard = true;
    show(next, true);
  };
  const onFocusOut = (ev) => { if (!target.contains(ev.relatedTarget)) { viaKeyboard = false; hide(); } };
  const onMotion = () => { paint(); };
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerleave', onLeave);
  target.addEventListener('keydown', onKey);
  target.addEventListener('focusout', onFocusOut);
  mq?.addEventListener?.('change', onMotion);
  let ro = null;
  paint();
  animate();
  if (typeof win?.ResizeObserver === 'function') {
    ro = new win.ResizeObserver(() => { if (model?.responsive === false) return; if (Math.abs(target.clientWidth - lastWidth) >= 1) paint(); else if (active >= 0 && model?.points?.[active]) place(model.points[active]); });
    ro.observe(target);
  }
  return {
    update(nextData, nextOptions) { state = { data: nextData, options: nextOptions ?? state.options }; active = -1; paint(); },
    /** Jump to the settled state (ends the entrance motion). */
    finish() { win?.cancelAnimationFrame?.(raf); progress = 1; paintCanvas(); },
    destroy() {
      win?.cancelAnimationFrame?.(raf);
      ro?.disconnect();
      mq?.removeEventListener?.('change', onMotion);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerleave', onLeave);
      target.removeEventListener('keydown', onKey);
      target.removeEventListener('focusout', onFocusOut);
      target.replaceChildren();
    },
  };
}
