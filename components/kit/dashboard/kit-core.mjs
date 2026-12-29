/**
 * Dashboard kit — shared helpers (validation, escaping, URL allow-lists, rich text, icons, colour roles,
 * standalone host, mounting).
 *
 * The kit is a domain-neutral layer over the source-based ports in components/fidelity/. The markup,
 * geometry and motion are the ports' (adapted from work by Gus Bavia, MIT License, Copyright (c) 2026
 * Gus Bavia — see each item's DERIVED_FROM and the licence copies next to this file); this file adds
 * only what a caller with their own content needs. No DOM access outside the mount helpers.
 */
import { escapeHtml } from '../../fidelity/city-dashboard/city-page-html.mjs';
import { safeImageUrl } from '../../fidelity/peaches-kpi-row/peaches-kpi-row.mjs';

export { escapeHtml, safeImageUrl };

// ---------------------------------------------------------------- provenance
export const UPSTREAMS = Object.freeze({
  city: Object.freeze({
    repository: 'gusbavia/city-sustainability-scorecard',
    commit: '87020be37c73b8b5e34c91407919987e55e75780',
    license: 'MIT',
    copyright: 'Copyright (c) 2026 Gus Bavia',
    licenseCopy: 'components/kit/dashboard/LICENSE-city-sustainability-scorecard.txt',
  }),
  peaches: Object.freeze({
    repository: 'gusbavia/the-world-of-peaches',
    commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
    license: 'MIT',
    copyright: 'Copyright (c) 2026 Gus Bavia',
    licenseCopy: 'components/kit/dashboard/LICENSE-the-world-of-peaches.txt',
  }),
});

/** Provenance record every kit item exports as DERIVED_FROM. */
export function derivedFrom(upstream, { fidelityId, module, paths, reuses }) {
  return Object.freeze({ fidelityId, module, reuses: Object.freeze([...reuses]), ...UPSTREAMS[upstream], paths: Object.freeze([...paths]) });
}

// ---------------------------------------------------------------- validation
/** Thrown for invalid input. The message names the path of the offending value and what was expected. */
export class KitInputError extends TypeError {
  constructor(path, expected, got) {
    super(`${path} must be ${expected}${got === undefined ? '' : ` (got ${describe(got)})`}`);
    this.name = 'KitInputError';
    this.path = path;
  }
}
function describe(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `an array of ${value.length}`;
  if (typeof value === 'string') return value.length > 40 ? `"${value.slice(0, 37)}…"` : `"${value}"`;
  if (typeof value === 'object') return `an object with keys ${Object.keys(value).slice(0, 6).join(', ') || '(none)'}`;
  return `${typeof value} ${String(value)}`;
}

export const isMissing = (v) => v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v));

export function object(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new KitInputError(path, 'an object', value);
  return value;
}

/** Display text: a string or a finite number. Missing values become `fallback` when one is given. */
export function text(value, path, { fallback, max = 2000 } = {}) {
  if (isMissing(value)) {
    if (fallback !== undefined) return fallback;
    throw new KitInputError(path, 'a non-empty string or a finite number', value);
  }
  if (typeof value !== 'string' && typeof value !== 'number') throw new KitInputError(path, 'a string or a finite number', value);
  const s = String(value);
  if (s.length > max) throw new KitInputError(path, `at most ${max} characters`, s);
  return s;
}

export function number(value, path, { min = -Infinity, max = Infinity, fallback } = {}) {
  if (value === null || value === undefined) {
    if (fallback !== undefined) return fallback;
    throw new KitInputError(path, 'a finite number', value);
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new KitInputError(path, 'a finite number', value);
  if (value < min || value > max) throw new KitInputError(path, `between ${min} and ${max}`, value);
  return value;
}

export function oneOf(value, allowed, path, fallback) {
  if (value === null || value === undefined) {
    if (fallback !== undefined) return fallback;
    throw new KitInputError(path, `one of ${allowed.join(', ')}`, value);
  }
  if (!allowed.includes(value)) throw new KitInputError(path, `one of ${allowed.join(', ')}`, value);
  return value;
}

export function list(value, path, { min = 0, max = Infinity, fallback } = {}) {
  if (value === null || value === undefined) {
    if (fallback !== undefined) return fallback;
    throw new KitInputError(path, 'an array', value);
  }
  if (!Array.isArray(value)) throw new KitInputError(path, 'an array', value);
  if (value.length < min || value.length > max) {
    throw new KitInputError(path, max === Infinity ? `an array of at least ${min} item(s)` : `an array of ${min} to ${max} item(s)`, value);
  }
  return value;
}

/** Identifier used in data-* attributes and callbacks: letters, digits, space, `_ . -`, at most 64 characters. */
export function ident(value, path, { fallback } = {}) {
  if (isMissing(value) && fallback !== undefined) return fallback;
  const s = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof s !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/.test(s)) {
    throw new KitInputError(path, 'an identifier (letters, digits, space, "_", "." or "-"; 1–64 characters)', value);
  }
  return s;
}

const stems = new Map();
/**
 * Stem of the ids an item writes (`aria-labelledby` and the like): `opts.idPrefix` when given (letters,
 * digits, "-" and "_", starting with a letter), otherwise `<name>-<n>` with a counter per name, so that two
 * items on one page never share an id.
 */
export function idPrefixOf(opts, name) {
  const given = opts?.idPrefix;
  if (given === null || given === undefined) {
    const n = (stems.get(name) ?? 0) + 1;
    stems.set(name, n);
    return `${name}-${n}`;
  }
  if (typeof given !== 'string' || !/^[A-Za-z][\w-]{0,63}$/.test(given)) throw new KitInputError('opts.idPrefix', 'an id stem (a letter, then letters, digits, "-" or "_"; at most 64 characters)', given);
  return given;
}

// ---------------------------------------------------------------- URLs and colours
/** Link targets: https:, http:, mailto:, site-relative paths, `#fragment` and `?query`. Anything else → null. */
export function safeLinkUrl(url) {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  if (!u || /[\s"'<>`\\]/.test(u)) return null;
  if (/^(https?:\/\/|mailto:)[^\s]+$/i.test(u)) return u;
  if (/^(#|\?|\.{0,2}\/)[^:]*$/.test(u)) return u;
  return null;
}

/** A CSS colour for inline styles: #rgb, #rrggbb, #rrggbbaa, rgb()/rgba() with plain numbers. */
export function color(value, path) {
  if (typeof value === 'string') {
    const v = value.trim();
    if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return v;
    if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/.test(v)) return v;
  }
  throw new KitInputError(path, 'a colour such as "#0066CC" or "rgb(0, 102, 204)"', value);
}

// ---------------------------------------------------------------- contrast
export const CONTRAST_MODES = Object.freeze(['author', 'aa']);
/**
 * The `contrast` option: 'author' (default: the source report's colours) or 'aa' (every text reaches 4.5:1 on
 * the item's own surfaces; colours in kit-contrast.css). Returns the attribute an item's root carries for it.
 */
export function contrastAttr(opts) {
  return oneOf(opts?.contrast, CONTRAST_MODES, 'opts.contrast', 'author') === 'aa' ? " data-kd-contrast='aa'" : '';
}

/** Red, green, blue (0–255) and alpha of a colour that `color()` accepts. */
function channels(value) {
  if (value[0] === '#') {
    const h = value.length <= 5 ? value.slice(1).replace(/./g, '$&$&') : value.slice(1);
    const [r, g, b, a = 255] = h.match(/../g).map((x) => parseInt(x, 16));
    return [r, g, b, a / 255];
  }
  const [r, g, b, a = 1] = value.match(/\d*\.?\d+/g).map(Number);
  return [r, g, b, a];
}
const luminance = (rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
/** WCAG contrast ratio (1–21) of two colours; a translucent `text` colour is laid over `background` first. */
export function contrastRatio(text, background = '#FFFFFF') {
  const back = channels(color(background, 'background')).slice(0, 3);
  const [r, g, b, a] = channels(color(text, 'text'));
  const [x, y] = [luminance([r, g, b].map((v, i) => a * v + (1 - a) * back[i])), luminance(back)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * Merge caller colour roles over an item's defaults; unknown roles and invalid colours are rejected. With
 * `contrast: 'aa'` a role of the caller must reach 4.5:1 on white too: the roles colour text, and carry white text.
 */
export function palette(defaults, overrides, path = 'opts.palette', opts = {}) {
  if (overrides === null || overrides === undefined) return defaults;
  object(overrides, path);
  const out = { ...defaults };
  for (const [role, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(defaults, role)) throw new KitInputError(`${path}.${role}`, `one of the colour roles ${Object.keys(defaults).join(', ')}`, role);
    out[role] = color(value, `${path}.${role}`);
    if (opts.contrast === 'aa' && contrastRatio(out[role]) < 4.5) throw new KitInputError(`${path}.${role}`, `at least 4.5:1 on white with contrast 'aa' (it is ${(Math.floor(contrastRatio(out[role]) * 100) / 100).toFixed(2)}:1)`, value);
  }
  return out;
}

/**
 * Colour role of a value. `tone` is a role name, or a rule `{ delta, goodWhen }`:
 * goodWhen 'up' (default) → good when delta >= 0; 'down' → good when delta <= 0 (lower is better).
 * A missing delta is `whenMissing` (default 'good', as the source measures treat BLANK).
 */
export function resolveTone(tone, roles, path, fallback) {
  if (tone === null || tone === undefined) return fallback;
  if (typeof tone === 'string') return oneOf(tone, roles, path);
  object(tone, path);
  const goodWhen = oneOf(tone.goodWhen, ['up', 'down'], `${path}.goodWhen`, 'up');
  const whenMissing = oneOf(tone.whenMissing, roles, `${path}.whenMissing`, 'good');
  if (isMissing(tone.delta)) return whenMissing;
  const delta = number(tone.delta, `${path}.delta`);
  return (goodWhen === 'down' ? delta <= 0 : delta >= 0) ? 'good' : 'bad';
}

// ---------------------------------------------------------------- rich text
/**
 * Inline content: a string, or an array of segments. A segment is a string or an object handled by one of
 * `handlers` (keyed by the segment's distinguishing property). Everything is escaped.
 */
export function rich(value, path, handlers = {}, { fallback } = {}) {
  if (isMissing(value)) {
    if (fallback !== undefined) return fallback;
    throw new KitInputError(path, 'text or an array of text segments', value);
  }
  if (typeof value === 'string' || typeof value === 'number') return escapeHtml(text(value, path));
  const segments = list(value, path, { max: 60 });
  return segments.map((seg, i) => {
    const p = `${path}[${i}]`;
    if (typeof seg === 'string' || typeof seg === 'number') return escapeHtml(String(seg));
    object(seg, p);
    for (const key of Object.keys(handlers)) if (key in seg) return handlers[key](seg, p);
    throw new KitInputError(p, `a string or a segment with one of: ${Object.keys(handlers).join(', ') || '(plain strings only)'}`, seg);
  }).join('');
}

export const strongSegment = { strong: (seg, p) => `<strong>${escapeHtml(text(seg.strong, `${p}.strong`))}</strong>` };

// ---------------------------------------------------------------- icons
const PATH_DATA = /^[MmZzLlHhVvCcSsQqTtAa0-9eE\s,.+-]{1,4000}$/;
const VIEW_BOX = /^-?\d+(\.\d+)? -?\d+(\.\d+)? \d+(\.\d+)? \d+(\.\d+)?$/;

/**
 * Resolve an icon spec to `{ viewBox, body }` (inner SVG markup).
 * `spec` is the name of an icon in `registry`, or `{ viewBox?: '0 0 24 24', paths: ['M…', …] }`
 * (path data only: digits, separators and the SVG path commands).
 */
export function icon(spec, registry, path, { close = '</path>' } = {}) {
  if (typeof spec === 'string') {
    const hit = Object.hasOwn(registry, spec) ? registry[spec] : null;
    if (!hit) throw new KitInputError(path, `one of the icons ${Object.keys(registry).join(', ')} or { paths: [...] }`, spec);
    return typeof hit === 'string' ? { viewBox: '0 0 24 24', body: hit } : hit;
  }
  object(spec, path);
  const viewBox = spec.viewBox ?? '0 0 24 24';
  if (typeof viewBox !== 'string' || !VIEW_BOX.test(viewBox)) throw new KitInputError(`${path}.viewBox`, 'four numbers such as "0 0 24 24"', viewBox);
  const paths = list(spec.paths, `${path}.paths`, { min: 1, max: 12 });
  const body = paths.map((d, i) => {
    if (typeof d !== 'string' || !PATH_DATA.test(d)) throw new KitInputError(`${path}.paths[${i}]`, 'SVG path data (commands, digits and separators only)', d);
    return close === '/>' ? `<path d='${d}'/>` : `<path d='${d}'>${close}`;
  }).join('');
  return { viewBox, body, paths };
}

// ---------------------------------------------------------------- standalone host
const px = (v, path) => `${number(v, path, { min: 1, max: 4000 })}px`;

/**
 * Wrap an item for use outside a report shell: the port's style scope (`.cty`) and a box with the HTML Content
 * visual's defaults (16 px text, line-height 1.5 — MEASURED in the port). `bare: true` returns the fragment
 * for composition inside a shell frame or another kit root (which then carries the `contrast` attribute).
 */
export function host(html, { item, scope = 'cty', bare = false, width, height, boxClass = '' } = {}, opts = {}) {
  const contrast = contrastAttr(opts);
  if (opts.bare ?? bare) return html;
  const w = opts.width ?? width;
  const h = opts.height ?? height;
  const style = [w == null ? '' : `--kd-w:${px(w, 'opts.width')}`, h == null ? '' : `--kd-h:${px(h, 'opts.height')}`].filter(Boolean).join(';');
  return `<div class='${scope} kd' data-kd-item='${item}'${contrast}><div class='kd-box${boxClass ? ` ${boxClass}` : ''}'${style ? ` style='${style}'` : ''}>${html}</div></div>`;
}

// ---------------------------------------------------------------- mounting
/** Render into `target` and return `{ update(nextInput), destroy() }`. `wire(target)` may return an unwire function. */
export function mountItem(target, render, input, opts = {}, wire, { keepFocus = false } = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  let current = input;
  let stem = null;
  const paint = () => {
    // `keepFocus`: controls carry data-kd-focus; after a re-render the same control has the focus again.
    const active = keepFocus ? target.ownerDocument.activeElement : null;
    const key = active && target.contains(active) ? active.getAttribute('data-kd-focus') : null;
    const tpl = target.ownerDocument.createElement('template');
    tpl.innerHTML = render(current, stem === null ? opts : { ...opts, idPrefix: stem }); // every caller value is escaped by the render function
    target.replaceChildren(tpl.content);
    // The ids of the first paint stay: a later paint must not hand out new ones.
    if (keepFocus && stem === null) stem = target.querySelector('[data-kd-stem]')?.getAttribute('data-kd-stem') ?? null;
    if (key !== null) [...target.querySelectorAll('[data-kd-focus]')].find((el) => el.getAttribute('data-kd-focus') === key)?.focus();
  };
  paint();
  const unwire = wire ? wire(target, opts) : null;
  return {
    update(next) { current = next; paint(); },
    destroy() { unwire?.(); target.replaceChildren(); },
  };
}

/**
 * Disclosure wiring shared by the cards with a hover explanation: hover and keyboard focus are CSS;
 * here a touch or pen tap toggles `data-open` on the tile, and Esc closes. `data-dismissed` keeps a closed
 * tile closed while it still matches :hover (a touch screen leaves :hover on the tapped tile) or has focus;
 * it goes when the mouse or the focus leaves the tile.
 */
export function wireDisclosures(target, selector, { attr = 'data-open' } = {}) {
  const closeAll = () => { for (const el of target.querySelectorAll(`[${attr}='true']`)) el.setAttribute(attr, 'false'); };
  const onPointer = (event) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return; // mouse uses :hover
    const tile = event.target.closest?.(selector);
    if (!tile || !target.contains(tile)) return;
    const open = tile.getAttribute(attr) === 'true';
    closeAll();
    tile.setAttribute(attr, String(!open));
    tile.toggleAttribute('data-dismissed', open);
  };
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    for (const tile of target.querySelectorAll(selector)) {
      if (tile.getAttribute(attr) === 'true' || tile.matches(':hover') || tile.matches(':focus')) tile.setAttribute('data-dismissed', '');
    }
    closeAll();
  };
  const onLeave = (event) => {
    if (event.type === 'pointerleave' && event.pointerType !== 'mouse') return;
    if (event.target.matches?.(selector)) event.target.removeAttribute('data-dismissed');
  };
  const doc = target.ownerDocument;
  target.addEventListener('pointerup', onPointer);
  doc.addEventListener('keydown', onKey); // on the document: Esc also closes an explanation opened by the mouse
  target.addEventListener('focusout', onLeave);
  target.addEventListener('pointerleave', onLeave, true);
  return () => {
    target.removeEventListener('pointerup', onPointer);
    doc.removeEventListener('keydown', onKey);
    target.removeEventListener('focusout', onLeave);
    target.removeEventListener('pointerleave', onLeave, true);
  };
}
