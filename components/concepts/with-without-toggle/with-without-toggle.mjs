/**
 * With / without comparison toggle - ORIGINAL_CONCEPT (MIT, this repository).
 *
 * An original, dependency-free implementation of a general interaction
 * pattern: one control flips a scenario panel between a "without" and a
 * "with" state, and copy, numbers and two small figures change with a short
 * animated transition. The idea was observed on a public website on
 * 2026-12-09 (see NOTES.md and catalog/web-interaction-references.json).
 * No code, CSS, text, images, fonts or brand were copied from it: markup,
 * styles, copy, palette, motion and figures here are this library's own.
 *
 * Contract
 * - renderWithWithoutToggle(input, { idPrefix, interactive, state, headingLevel })
 *   returns an HTML string. Default (interactive: false) is static, script-free
 *   markup with no dead controls: it is what a page shows without JavaScript.
 * - mountWithWithoutToggle(target, input, options) renders the interactive
 *   version and returns { update, destroy, setState, getState, toggle }.
 * Every caller-supplied string is HTML-escaped; numbers are validated.
 */

export const CONCEPT = Object.freeze({
  id: 'with-without-toggle',
  fidelity: 'ORIGINAL_CONCEPT',
  reference: 'https://fraserlight.com/',
  observedOn: '2026-12-09',
  copied: 'nothing (idea only)',
});

export const STATES = Object.freeze(['without', 'with']);
export const LIMITS = Object.freeze({ text: 400, metrics: 4, splitParts: 3, dots: 60, decimals: 3 });
/** Timing of the value tween; the CSS transitions use the custom properties on .wwt. */
export const MOTION = Object.freeze({ valueDelay: 80, valueDuration: 700, dotStep: 28, announceDelay: 300 });
const BAR_W = 1000;
const SETTLED_RADIUS = 6000; // px; larger than any realistic panel diagonal
const BAR_H = 28;

const DEFAULT_LABELS = Object.freeze({
  group: 'Compare',
  without: 'Without',
  with: 'With',
  baseline: 'Baseline',
  deltaSuffix: 'vs without',
  noChange: 'No change',
  dotsOpen: 'Open',
  dotsClosed: 'Closed',
  staticNote: 'Showing: {state}. The comparison switch needs JavaScript.',
});

// ---------------------------------------------------------------- validation

function text(value, path, { optional = false } = {}) {
  if (value == null && optional) return null;
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${path} must be a non-empty string`);
  if (value.length > LIMITS.text) throw new RangeError(`${path} is longer than ${LIMITS.text} characters`);
  return value.trim();
}

function amount(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new TypeError(`${path} must be a finite number >= 0`);
  return value;
}

function count(value, path) {
  if (!Number.isInteger(value) || value < 0 || value > LIMITS.dots) throw new RangeError(`${path} must be an integer from 0 to ${LIMITS.dots}`);
  return value;
}

function decimalsOf(value, path) {
  if (value == null) return 0;
  if (!Number.isInteger(value) || value < 0 || value > LIMITS.decimals) throw new RangeError(`${path} must be an integer from 0 to ${LIMITS.decimals}`);
  return value;
}

const ID = /^[a-z][a-z0-9-]{0,31}$/;
function uniqueIds(items, path) {
  const seen = new Set();
  for (const [i, item] of items.entries()) {
    if (typeof item?.id !== 'string' || !ID.test(item.id)) throw new TypeError(`${path}[${i}].id must match ${ID}`); // also a row that is null or not an object
    if (seen.has(item.id)) throw new RangeError(`${path}[${i}].id "${item.id}" is not unique`);
    seen.add(item.id);
  }
}

export function otherState(state) {
  return state === 'with' ? 'without' : 'with';
}

function requireState(value, path) {
  if (!STATES.includes(value)) throw new RangeError(`${path} must be "without" or "with"`);
  return value;
}

/**
 * Validate and normalise the input. Returns a plain model; strings are NOT
 * escaped here (rendering escapes them).
 */
export function normalizeInput(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const rawLabels = input.labels ?? {};
  if (typeof rawLabels !== 'object' || Array.isArray(rawLabels)) throw new TypeError('labels must be an object');
  const labels = {};
  for (const key of Object.keys(DEFAULT_LABELS)) labels[key] = rawLabels[key] == null ? DEFAULT_LABELS[key] : text(rawLabels[key], `labels.${key}`);

  const states = {};
  for (const s of STATES) {
    const raw = input.states?.[s];
    if (!raw || typeof raw !== 'object') throw new TypeError(`states.${s} is required`);
    states[s] = {
      headline: text(raw.headline, `states.${s}.headline`),
      summary: text(raw.summary, `states.${s}.summary`, { optional: true }),
      announce: text(raw.announce, `states.${s}.announce`, { optional: true }) ?? `${labels[s]}.`,
    };
  }

  const rawMetrics = input.metrics ?? [];
  if (!Array.isArray(rawMetrics) || rawMetrics.length > LIMITS.metrics) throw new RangeError(`metrics must be an array of at most ${LIMITS.metrics}`);
  uniqueIds(rawMetrics, 'metrics');
  const metrics = rawMetrics.map((m, i) => {
    const unit = text(m.unit, `metrics[${i}].unit`, { optional: true }) ?? '';
    return {
      id: m.id,
      label: text(m.label, `metrics[${i}].label`),
      unit,
      deltaUnit: text(m.deltaUnit, `metrics[${i}].deltaUnit`, { optional: true }) ?? (unit === '%' ? 'pts' : unit),
      decimals: decimalsOf(m.decimals, `metrics[${i}].decimals`),
      values: { without: amount(m.without, `metrics[${i}].without`), with: amount(m.with, `metrics[${i}].with`) },
    };
  });

  let split = null;
  if (input.split != null) {
    const raw = input.split;
    const parts = raw.parts;
    if (!Array.isArray(parts) || parts.length < 2 || parts.length > LIMITS.splitParts) throw new RangeError(`split.parts must have 2 to ${LIMITS.splitParts} parts`);
    uniqueIds(parts, 'split.parts');
    const normalised = parts.map((p, i) => ({
      id: p.id,
      label: text(p.label, `split.parts[${i}].label`),
      values: { without: amount(p.without, `split.parts[${i}].without`), with: amount(p.with, `split.parts[${i}].with`) },
    }));
    const totals = STATES.map((s) => normalised.reduce((sum, p) => sum + p.values[s], 0));
    const scale = Math.max(...totals);
    if (!(scale > 0)) throw new RangeError('split needs a positive total in at least one state');
    split = { label: text(raw.label, 'split.label'), unit: text(raw.unit, 'split.unit', { optional: true }) ?? '', decimals: decimalsOf(raw.decimals, 'split.decimals'), parts: normalised, scale };
  }

  let dots = null;
  if (input.dots != null) {
    const raw = input.dots;
    const values = { without: count(raw.without, 'dots.without'), with: count(raw.with, 'dots.with') };
    dots = { label: text(raw.label, 'dots.label'), values, total: Math.max(values.without, values.with) };
  }

  return {
    eyebrow: text(input.eyebrow, 'eyebrow', { optional: true }),
    title: text(input.title, 'title'),
    intro: text(input.intro, 'intro', { optional: true }),
    footnote: text(input.footnote, 'footnote', { optional: true }),
    initialState: input.initialState == null ? 'with' : requireState(input.initialState, 'initialState'),
    labels,
    states,
    metrics,
    split,
    dots,
  };
}

// ---------------------------------------------------------------- formatting and geometry (pure)

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Half away from zero on the printed digits. This file has no imports, so the rule of components/fidelity/peaches-kpi-row/rounding.mjs stands here once more; rounding.test.mjs compares the two. */
const roundHalfAway = (value, decimals) => {
  const size = Math.abs(value);
  if (size < 1e-6) return 0;
  const [whole, fraction = ''] = String(size).split('.');
  if (size >= 2 ** 53 || fraction.length <= decimals) return value;
  const missing = Math.min(1e-3, Math.max(1e-9, size * 10 ** decimals * 2 ** -51));
  const up = Number(`0.${fraction.slice(decimals)}`) >= 0.5 - missing;
  return Math.sign(value) * Number(`${BigInt(whole + fraction.slice(0, decimals)) + (up ? 1n : 0n)}e-${decimals}`);
};

/** Fixed decimals, en-US grouping, never "-0". */
export function formatNumber(value, decimals = 0) {
  if (!Number.isFinite(value)) return '–';
  const rounded = roundHalfAway(value, decimals);
  return (Object.is(rounded, -0) ? 0 : rounded).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

const tight = (unit) => unit === '%' || unit === '';
/** "91%", "0.5 days", "4.5 h" */
export function withUnit(formatted, unit) {
  return tight(unit) ? `${formatted}${unit}` : `${formatted} ${unit}`;
}

/** Change from the "without" state to the "with" state, e.g. "+53 pts vs without". */
export function formatDelta(metric, labels = DEFAULT_LABELS) {
  const diff = roundHalfAway(metric.values.with - metric.values.without, metric.decimals);
  if (diff === 0) return `${labels.noChange} ${labels.deltaSuffix}`;
  const sign = diff > 0 ? '+' : '−';
  return `${sign}${withUnit(formatNumber(Math.abs(diff), metric.decimals), metric.deltaUnit)} ${labels.deltaSuffix}`;
}

/** Segment rectangles and gap positions of the split bar (viewBox units) for part values. */
export function splitGeometry(values, scale, width = BAR_W) {
  let x = 0;
  const segments = values.map((v) => {
    const w = scale > 0 ? (Math.max(0, v) / scale) * width : 0;
    const seg = { x, width: w };
    x += w;
    return seg;
  });
  return { segments, gaps: segments.slice(0, -1).map((s) => s.x + s.width), filled: x };
}

/**
 * Per-dot transition delays (ms) for a change from `from` to `to` open dots.
 * Closing runs from the last open dot backwards; opening runs forwards.
 */
export function dotDelays(from, to, total, step = MOTION.dotStep) {
  const delays = new Array(total).fill(0);
  if (to < from) for (let i = from - 1, k = 0; i >= to; i -= 1, k += 1) delays[i] = k * step;
  if (to > from) for (let i = from, k = 0; i < to; i += 1, k += 1) delays[i] = k * step;
  return delays;
}

/**
 * Circle that grows from `origin` (centre of the chosen option) until it
 * covers `panel`. Both are DOMRect-like; result is relative to the panel.
 */
export function washGeometry(panel, origin) {
  const x = origin.left + origin.width / 2 - panel.left;
  const y = origin.top + origin.height / 2 - panel.top;
  const corners = [[0, 0], [panel.width, 0], [0, panel.height], [panel.width, panel.height]];
  const r = Math.max(...corners.map(([cx, cy]) => Math.hypot(cx - x, cy - y)));
  return { x: Math.round(x), y: Math.round(y), r: Math.ceil(r) + 2 };
}

/** Keys handled on top of native radio behaviour (arrows and Space are native). */
export function nextStateForKey(key, current) {
  if (key === 'Enter') return otherState(current);
  if (key === 'Home') return 'without';
  if (key === 'End') return 'with';
  return null;
}

export const easeOutCubic = (t) => 1 - (1 - t) ** 3;

/** Numbers shown in a state, in render order. */
export function valuesFor(model, state) {
  return {
    metrics: model.metrics.map((m) => m.values[state]),
    split: model.split ? model.split.parts.map((p) => p.values[state]) : [],
    dots: model.dots ? model.dots.values[state] : 0,
  };
}

export function lerpValues(a, b, t) {
  const mix = (x, y) => x + (y - x) * t;
  return { metrics: a.metrics.map((x, i) => mix(x, b.metrics[i])), split: a.split.map((x, i) => mix(x, b.split[i])), dots: mix(a.dots, b.dots) };
}

/** Accessible names that describe the final state of each figure. */
export function figureLabels(model, state) {
  const out = {};
  if (model.split) {
    const parts = model.split.parts.map((p) => `${p.label} ${withUnit(formatNumber(p.values[state], model.split.decimals), model.split.unit)}`);
    out.split = `${model.split.label}: ${parts.join(', ')}`;
  }
  if (model.dots) out.dots = `${model.dots.label}: ${model.dots.values[state]} of ${model.dots.total}`;
  return out;
}

// ---------------------------------------------------------------- markup

let instanceCounter = 0;
const SAFE_PREFIX = /^[A-Za-z][\w-]{0,63}$/;

function resolveId(idPrefix) {
  if (idPrefix == null) return `wwt-${++instanceCounter}`;
  if (typeof idPrefix !== 'string' || !SAFE_PREFIX.test(idPrefix)) throw new TypeError('idPrefix must start with a letter and contain only letters, digits, "_" or "-"');
  return idPrefix;
}

const hidden = (active) => (active ? '' : ' aria-hidden="true"');

function variantPair(state, render) {
  return STATES.map((s) => `<span class="wwt-variant" data-for="${s}"${hidden(s === state)}>${render(s)}</span>`).join('');
}

function switchMarkup(m, id, state, interactive) {
  const L = m.labels;
  if (!interactive) {
    const note = escapeHtml(L.staticNote).replaceAll('{state}', escapeHtml(L[state]));
    return `<div class="wwt-switch wwt-switch--static" aria-hidden="true"><div class="wwt-track"><span class="wwt-thumb"></span>${STATES.map((s) => `<span class="wwt-opt" data-side="${s}"><span class="wwt-opt-text">${escapeHtml(L[s])}</span></span>`).join('')}</div></div>
<p class="wwt-static-note">${note}</p>`;
  }
  const option = (s) => `<label class="wwt-opt" data-side="${s}"><input class="wwt-radio" type="radio" name="${id}-state" value="${s}"${s === state ? ' checked' : ''}><span class="wwt-ring" aria-hidden="true"></span><span class="wwt-opt-text">${escapeHtml(L[s])}</span></label>`;
  return `<fieldset class="wwt-switch" data-switch><legend class="wwt-sr">${escapeHtml(L.group)}</legend><div class="wwt-track"><span class="wwt-thumb" aria-hidden="true"></span>${STATES.map(option).join('')}</div></fieldset>`;
}

function metricMarkup(m, metric, i, state) {
  const value = formatNumber(metric.values[state], metric.decimals);
  const unit = metric.unit ? `<span class="wwt-unit"${tight(metric.unit) ? ' data-tight' : ''} aria-hidden="true">${escapeHtml(metric.unit)}</span>` : '';
  const delta = variantPair(state, (s) => escapeHtml(s === 'without' ? m.labels.baseline : formatDelta(metric, m.labels)));
  return `<div class="wwt-metric" data-metric="${metric.id}"><dt class="wwt-metric-label">${escapeHtml(metric.label)}</dt><dd class="wwt-metric-value"><span class="wwt-num" data-num="metric-${i}" aria-hidden="true">${value}</span>${unit}<span class="wwt-sr" data-sr="metric-${i}">${escapeHtml(withUnit(value, metric.unit))}</span></dd><dd class="wwt-metric-delta"><span class="wwt-stack">${delta}</span></dd></div>`;
}

function splitMarkup(m, state, labels) {
  const sp = m.split;
  const geo = splitGeometry(sp.parts.map((p) => p.values[state]), sp.scale);
  const rects = geo.segments.map((g, i) => `<rect class="wwt-seg" data-slot="${i + 1}" x="${g.x.toFixed(2)}" y="0" width="${g.width.toFixed(2)}" height="${BAR_H}"/>`).join('');
  const gaps = geo.gaps.map((x) => `<line class="wwt-gap" x1="${x.toFixed(2)}" x2="${x.toFixed(2)}" y1="0" y2="${BAR_H}" vector-effect="non-scaling-stroke"/>`).join('');
  const legend = sp.parts.map((p, i) => {
    const value = formatNumber(p.values[state], sp.decimals);
    return `<li class="wwt-legend-item"><span class="wwt-swatch" data-slot="${i + 1}" aria-hidden="true"></span><span class="wwt-legend-name">${escapeHtml(p.label)}</span> <span class="wwt-legend-val"><span class="wwt-num" data-num="split-${i}" aria-hidden="true">${value}</span><span aria-hidden="true">${tight(sp.unit) ? '' : ' '}${escapeHtml(sp.unit)}</span><span class="wwt-sr" data-sr="split-${i}">${escapeHtml(withUnit(value, sp.unit))}</span></span></li>`;
  }).join('');
  return `<figure class="wwt-fig" data-fig="split"><figcaption class="wwt-fig-cap">${escapeHtml(sp.label)}</figcaption><div class="wwt-bar" role="img" data-label="split" aria-label="${escapeHtml(labels.split)}"><svg class="wwt-bar-svg" viewBox="0 0 ${BAR_W} ${BAR_H}" preserveAspectRatio="none" focusable="false" aria-hidden="true">${rects}${gaps}</svg></div><ul class="wwt-legend">${legend}</ul></figure>`;
}

function dotsMarkup(m, state, labels) {
  const d = m.dots;
  const open = d.values[state];
  const dots = Array.from({ length: d.total }, (_, i) => `<span class="wwt-dot" data-open="${i < open}"></span>`).join('');
  return `<figure class="wwt-fig" data-fig="dots"><figcaption class="wwt-fig-cap">${escapeHtml(d.label)}</figcaption><div class="wwt-dots-row"><p class="wwt-dots-count" aria-hidden="true"><span class="wwt-num" data-num="dots">${open}</span><span class="wwt-dots-of"> / ${d.total}</span></p><div class="wwt-dots" role="img" data-label="dots" aria-label="${escapeHtml(labels.dots)}">${dots}</div></div><p class="wwt-dots-key" aria-hidden="true"><span class="wwt-key"><span class="wwt-dot" data-open="true"></span>${escapeHtml(m.labels.dotsOpen)}</span><span class="wwt-key"><span class="wwt-dot" data-open="false"></span>${escapeHtml(m.labels.dotsClosed)}</span></p></figure>`;
}

/**
 * Render the component as an HTML string. Static by default (no form
 * controls, no live region): pass `interactive: true` only when the markup
 * will be mounted by mountWithWithoutToggle.
 */
export function renderWithWithoutToggle(input, options = {}) {
  const { idPrefix, interactive = false, state, headingLevel = 2 } = options ?? {};
  const m = normalizeInput(input);
  const id = resolveId(idPrefix);
  const s = state == null ? m.initialState : requireState(state, 'state');
  if (![2, 3, 4, 5].includes(headingLevel)) throw new RangeError('headingLevel must be 2, 3, 4 or 5');
  const h = `h${headingLevel}`;
  const sub = `h${headingLevel + 1}`;
  const labels = figureLabels(m, s);

  const head = `<header class="wwt-head">${m.eyebrow ? `<p class="wwt-eyebrow">${escapeHtml(m.eyebrow)}</p>` : ''}<${h} class="wwt-title" id="${id}-title">${escapeHtml(m.title)}</${h}>${m.intro ? `<p class="wwt-intro">${escapeHtml(m.intro)}</p>` : ''}</header>`;
  const story = `<div class="wwt-stack wwt-copy">${STATES.map((st) => `<div class="wwt-variant" data-for="${st}"${hidden(st === s)}><${sub} class="wwt-headline">${escapeHtml(m.states[st].headline)}</${sub}>${m.states[st].summary ? `<p class="wwt-summary">${escapeHtml(m.states[st].summary)}</p>` : ''}</div>`).join('')}</div>`;
  const metrics = m.metrics.length ? `<dl class="wwt-metrics" data-count="${m.metrics.length}">${m.metrics.map((metric, i) => metricMarkup(m, metric, i, s)).join('')}</dl>` : '';
  const figures = m.split || m.dots ? `<div class="wwt-figures">${m.split ? splitMarkup(m, s, labels) : ''}${m.dots ? dotsMarkup(m, s, labels) : ''}</div>` : '';

  return `<section class="wwt" id="${id}" data-state="${s}" data-mode="${interactive ? 'interactive' : 'static'}" data-figures="${figures ? 'yes' : 'no'}" aria-labelledby="${id}-title">
${head}
<div class="wwt-controls">${switchMarkup(m, id, s, interactive)}</div>
<div class="wwt-panel" data-panel>${STATES.map((st) => `<span class="wwt-wash" data-for="${st}" aria-hidden="true"></span>`).join('')}<div class="wwt-body"><div class="wwt-story">${story}${metrics}</div>${figures}</div></div>
${m.footnote ? `<p class="wwt-footnote">${escapeHtml(m.footnote)}</p>` : ''}${interactive ? '<p class="wwt-sr" role="status" aria-live="polite" aria-atomic="true" data-live></p>' : ''}
</section>`;
}

// ---------------------------------------------------------------- mount

/**
 * Mount the interactive component into `target` (any static markup already in
 * it is replaced). Options: idPrefix, initialState, headingLevel,
 * reducedMotion (boolean; default follows prefers-reduced-motion),
 * onChange(next, previous).
 */
export function mountWithWithoutToggle(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  options ??= {}; // null means no options
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  const idPrefix = resolveId(options.idPrefix);
  const raf = (fn) => win.requestAnimationFrame(fn);
  const caf = (handle) => win.cancelAnimationFrame(handle);
  const reduce = () => options.reducedMotion ?? Boolean(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  let model;
  let state;
  let root;
  let shown; // numbers currently painted
  let tweenHandle = 0;
  let readyHandle = 0;
  let announceTimer = 0;

  const q = (sel) => root.querySelector(sel);
  const qa = (sel) => [...root.querySelectorAll(sel)];

  function paint(values) {
    model.metrics.forEach((metric, i) => { const el = q(`[data-num="metric-${i}"]`); if (el) el.textContent = formatNumber(values.metrics[i], metric.decimals); });
    if (model.split) {
      model.split.parts.forEach((part, i) => { const el = q(`[data-num="split-${i}"]`); if (el) el.textContent = formatNumber(values.split[i], model.split.decimals); });
      const geo = splitGeometry(values.split, model.split.scale);
      qa('.wwt-seg').forEach((rect, i) => { rect.setAttribute('x', geo.segments[i].x.toFixed(2)); rect.setAttribute('width', geo.segments[i].width.toFixed(2)); });
      qa('.wwt-gap').forEach((line, i) => { line.setAttribute('x1', geo.gaps[i].toFixed(2)); line.setAttribute('x2', geo.gaps[i].toFixed(2)); });
    }
    if (model.dots) { const el = q('[data-num="dots"]'); if (el) el.textContent = String(Math.round(values.dots)); }
  }

  function syncSemantics() {
    for (const el of qa('.wwt-variant')) {
      if (el.dataset.for === state) el.removeAttribute('aria-hidden');
      else el.setAttribute('aria-hidden', 'true');
    }
    for (const radio of qa('.wwt-radio')) radio.checked = radio.value === state;
    const finals = valuesFor(model, state);
    model.metrics.forEach((metric, i) => { const el = q(`[data-sr="metric-${i}"]`); if (el) el.textContent = withUnit(formatNumber(finals.metrics[i], metric.decimals), metric.unit); });
    if (model.split) model.split.parts.forEach((p, i) => { const el = q(`[data-sr="split-${i}"]`); if (el) el.textContent = withUnit(formatNumber(finals.split[i], model.split.decimals), model.split.unit); });
    const labels = figureLabels(model, state);
    const bar = q('[data-label="split"]');
    if (bar) bar.setAttribute('aria-label', labels.split);
    const dots = q('[data-label="dots"]');
    if (dots) dots.setAttribute('aria-label', labels.dots);
  }

  function animateValues(animate) {
    caf(tweenHandle);
    const goal = valuesFor(model, state);
    if (!animate) {
      shown = goal;
      paint(goal);
      root.removeAttribute('data-animating');
      return;
    }
    const from = shown;
    const start = win.performance.now() + MOTION.valueDelay;
    root.setAttribute('data-animating', '');
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - start) / MOTION.valueDuration));
      shown = p === 1 ? goal : lerpValues(from, goal, easeOutCubic(p));
      paint(shown);
      if (p < 1) tweenHandle = raf(step);
      else root.removeAttribute('data-animating');
    };
    tweenHandle = raf(step);
  }

  function moveDots(previous, animate) {
    if (!model.dots) return;
    const from = model.dots.values[previous];
    const to = model.dots.values[state];
    const delays = animate ? dotDelays(from, to, model.dots.total) : new Array(model.dots.total).fill(0);
    qa('.wwt-dots .wwt-dot').forEach((dot, i) => {
      dot.style.transitionDelay = `${delays[i]}ms`; // CSSOM, not an inline style attribute in markup
      dot.setAttribute('data-open', String(i < to));
    });
  }

  // Once a surface has finished spreading it switches to a radius that covers any later panel size.
  function settleWash() {
    root.setAttribute('data-settled', '');
    root.style.setProperty('--wwt-r', `${SETTLED_RADIUS}px`);
  }

  function placeWash() {
    root.removeAttribute('data-settled');
    const panel = q('[data-panel]');
    const option = q(`.wwt-opt[data-side="${state}"]`);
    if (!panel || !option) return;
    const panelRect = panel.getBoundingClientRect();
    if (!panelRect.width || !panelRect.height) { settleWash(); return; } // hidden: nothing to animate from
    const g = washGeometry(panelRect, option.getBoundingClientRect());
    root.style.setProperty('--wwt-ox', `${g.x}px`);
    root.style.setProperty('--wwt-oy', `${g.y}px`);
    root.style.setProperty('--wwt-r', `${g.r}px`);
    if (state === 'with') { // the glow stays where the "with" surface started
      root.style.setProperty('--wwt-gx', `${g.x}px`);
      root.style.setProperty('--wwt-gy', `${g.y}px`);
    }
  }

  function announce() {
    win.clearTimeout(announceTimer);
    announceTimer = win.setTimeout(() => {
      const live = q('[data-live]');
      if (live) live.textContent = model.states[state].announce;
    }, MOTION.announceDelay);
  }

  function setState(next, { animate = true, announce: speak = true } = {}) {
    requireState(next, 'state');
    if (next === state) { syncSemantics(); return state; }
    const previous = state;
    state = next;
    const motion = animate && !reduce();
    placeWash();
    root.dataset.state = state;
    syncSemantics();
    moveDots(previous, motion);
    animateValues(motion);
    if (!motion) settleWash();
    if (speak) announce();
    options.onChange?.(state, previous);
    return state;
  }

  function onChange(event) {
    const radio = event.target;
    if (!radio?.classList?.contains('wwt-radio') || !root.contains(radio)) return;
    if (radio.checked) setState(radio.value);
  }

  function onTransitionEnd(event) {
    const el = event.target;
    if (event.propertyName !== 'clip-path' || !el?.classList?.contains('wwt-wash') || !root.contains(el) || el.dataset.for !== state) return;
    settleWash();
  }

  function onKeydown(event) {
    const radio = event.target;
    if (!radio?.classList?.contains('wwt-radio') || !root.contains(radio)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = nextStateForKey(event.key, state);
    if (!next) return;
    event.preventDefault(); // Enter must not submit a host form
    setState(next);
    q(`.wwt-radio[value="${next}"]`)?.focus();
  }

  function build(data, keepState) {
    model = normalizeInput(data);
    if (!keepState) state = options.initialState == null ? model.initialState : requireState(options.initialState, 'options.initialState');
    caf(tweenHandle);
    caf(readyHandle);
    const template = doc.createElement('template');
    template.innerHTML = renderWithWithoutToggle(data, { idPrefix, interactive: true, state, headingLevel: options.headingLevel ?? 2 }); // every value escaped by the renderer
    target.replaceChildren(template.content);
    root = target.querySelector('.wwt');
    shown = valuesFor(model, state);
    // Enable transitions only after the first frame so mounting never animates.
    readyHandle = raf(() => { readyHandle = raf(() => root.setAttribute('data-ready', '')); });
  }

  build(input, false);
  target.addEventListener('change', onChange);
  target.addEventListener('keydown', onKeydown);
  target.addEventListener('transitionend', onTransitionEnd);

  return {
    setState,
    getState: () => state,
    toggle: (opts) => setState(otherState(state), opts),
    update(next) { win.clearTimeout(announceTimer); build(next, true); },
    destroy() {
      caf(tweenHandle);
      caf(readyHandle);
      win.clearTimeout(announceTimer);
      target.removeEventListener('change', onChange);
      target.removeEventListener('keydown', onKeydown);
      target.removeEventListener('transitionend', onTransitionEnd);
      target.replaceChildren();
    },
  };
}

export { renderWithWithoutToggle as render, mountWithWithoutToggle as mount };
