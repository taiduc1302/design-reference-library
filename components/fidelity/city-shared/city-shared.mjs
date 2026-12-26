/**
 * Shared helpers for the City Sustainability Scorecard source adaptations
 * (VF-04). Adapted from "City Sustainability Scorecard" by Gus Bavia (MIT
 * License, Copyright (c) 2026 Gus Bavia): gusbavia/city-sustainability-scorecard
 * at 87020be37c73b8b5e34c91407919987e55e75780. The helpers reproduce the DAX
 * functions the measures use (FORMAT, INT, TOPN with ties, MAXX/MINX year
 * picks) so each component's compute*Model can mirror its measure's VARs.
 */
import { escapeHtml, safeImageUrl, formatFixed, roundHalfAway, idStem, toggleExplanation, wireDismissReset } from '../peaches-kpi-row/peaches-kpi-row.mjs';

export { escapeHtml, safeImageUrl, formatFixed, idStem, toggleExplanation, wireDismissReset };

export const CITY_SOURCE = Object.freeze({
  repository: 'gusbavia/city-sustainability-scorecard',
  commit: '87020be37c73b8b5e34c91407919987e55e75780',
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  licenseCopy: 'components/fidelity/city-shared/LICENSE-city-sustainability-scorecard.txt',
});

/**
 * The five scorecard dimensions. `measure` is the source measure name,
 * `lowerIsBetter` marks Emissions (the measures invert their logic for it).
 * Housing affordability is a rent-to-income style score in the source, but the
 * Page-4 measures treat higher as better; each component keeps its measure's rule.
 */
export const CITY_DIMENSIONS = Object.freeze(['livability', 'affordability', 'transit', 'emissions', 'greenSpace']);

/** The input of a component is one object; null, a text, a number and an array are refused. */
export function requireInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('input must be an object');
  return input;
}

/**
 * For the `warnings` of a model: the scores of the scorecard run from 0 to 100, but no measure checks it.
 * @param {[string, unknown][]} values  [name in the input, value]
 * @returns {string[]} one sentence, or none when every number is inside the scale
 */
export function scaleWarnings(values) {
  const out = values.filter(([, value]) => typeof value === 'number' && (value < 0 || value > 100));
  if (out.length === 0) return [];
  const more = out.length === 1 ? '' : ` (and ${out.length - 1} more)`;
  return [`${out[0][0]} is ${out[0][1]}, outside 0 to 100${more}: the source has no range check and draws it as it is.`];
}

export function requireNumber(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(`${path} must be a finite number`);
  return value;
}

export function requireText(value, path) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${path} must be a non-empty string`);
  return value;
}

export function requireYear(value, path) {
  if (!Number.isInteger(value)) throw new TypeError(`${path} must be an integer year`);
  return value;
}

/**
 * Validate a yearly series [{year, value}] (one row per year, finite values)
 * and return it sorted by year. Mirrors VALUES('City Metrics'[Year]) with the
 * measure evaluated per year for the selected city.
 */
export function yearSeries(list, path) {
  if (!Array.isArray(list)) throw new TypeError(`${path} must be an array`);
  const seen = new Set();
  const rows = list.map((row, i) => {
    const year = requireYear(row?.year, `${path}[${i}].year`);
    if (seen.has(year)) throw new RangeError(`${path} has two rows for ${year}`);
    seen.add(year);
    return { year, value: requireNumber(row?.value, `${path}[${i}].value`) };
  });
  return rows.sort((a, b) => a.year - b.year);
}

/** DAX INT(): rounds down to the nearest integer. */
export const daxInt = (x) => Math.floor(x);

/** DIVIDE(a, b) with BLANK on a zero denominator (returned as null). */
export const daxDivide = (a, b) => (b === 0 || !Number.isFinite(a) || !Number.isFinite(b) ? null : a / b);

/**
 * TOPN(n, rows, key, order): the first n rows plus every row tied with the
 * n-th value (DAX keeps ties at the boundary). Input order is kept for ties.
 */
export function topnTies(rows, n, key, order = 'DESC') {
  const sorted = [...rows].sort((a, b) => (order === 'DESC' ? key(b) - key(a) : key(a) - key(b)));
  if (sorted.length <= n) return sorted;
  const edge = key(sorted[n - 1]);
  return sorted.filter((row, i) => i < n || key(row) === edge);
}

/**
 * CALCULATE(MAXX(VALUES(Year), Year), TOPN(1, VALUES(Year), [m], order)):
 * the latest year among the years that tie for the best value.
 */
export function topYear(series, order) {
  return Math.max(...topnTies(series, 1, (r) => r.value, order).map((r) => r.year));
}

/**
 * FORMAT(value, pattern) for the patterns the City measures use:
 * "0", "0.0", "0.00", "0.#", "0.##", "#,##0", "+0.0;-0.0", "+0.00;-0.00", "+0;-0".
 * Two-section patterns: zero takes the first section; the second section
 * receives the absolute value, so -0.04 with "+0.0;-0.0" prints "-0.0".
 */
export function formatDax(value, pattern) {
  if (!Number.isFinite(value)) return '';
  const sections = pattern.split(';');
  if (sections.length === 2) {
    const [pos, neg] = sections;
    const section = value < 0 ? neg : pos;
    const sign = section.startsWith('+') ? '+' : section.startsWith('-') ? '-' : '';
    return sign + formatDax(Math.abs(value), section.replace(/^[+-]/, ''));
  }
  if (pattern === '0.00') {
    if (Math.abs(value) >= 1e21) return `${formatFixed(value, '0')}.00`;
    const r = roundHalfAway(value, 2);
    return (r === 0 ? 0 : r).toFixed(2);
  }
  return formatFixed(value, pattern);
}

/**
 * Wrap an SVG document as a data URI. The source writes
 * "data:image/svg+xml;utf8," followed by raw markup; here the markup is
 * percent-encoded so '#', quotes and caller text cannot break the URI.
 */
export function svgDataUri(svg) {
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29');
}

/** Escape text for SVG/XML content and attribute values. */
export const escapeXml = escapeHtml;

/** Shared disclosure wiring: touch tap toggles [data-open], Esc dismisses hover/focus/tap. */
export function wireDisclosure(target, selector) {
  const onPointer = (event) => {
    const tile = event.target.closest?.(selector);
    if (!tile || !target.contains(tile)) return;
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    const open = tile.getAttribute('data-open') === 'true';
    for (const other of target.querySelectorAll('[data-open]')) other.removeAttribute('data-open');
    if (!open) { tile.setAttribute('data-open', 'true'); tile.removeAttribute('data-dismissed'); }
    else tile.setAttribute('data-dismissed', 'true'); // a touch screen leaves :hover on the tapped tile
  };
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    for (const tile of target.querySelectorAll(selector)) {
      if (tile.hasAttribute('data-open') || tile.matches(':hover') || tile.matches(':focus-within')) tile.setAttribute('data-dismissed', 'true');
      tile.removeAttribute('data-open');
    }
  };
  const onReset = (event) => {
    if (event.type === 'pointerleave' && event.pointerType !== 'mouse') return; // a finger "leaves" after every tap
    // The focus can also leave from inside a tile (a text that scrolls), but not while it only moves within the tile.
    const tile = event.type === 'focusout' ? event.target.closest?.(selector) : event.target.matches?.(selector) ? event.target : null;
    if (tile && !tile.contains(event.relatedTarget ?? null)) tile.removeAttribute('data-dismissed');
  };
  const doc = target.ownerDocument;
  target.addEventListener('pointerup', onPointer);
  doc.addEventListener('keydown', onKey); // Esc also dismisses a mouse-hover disclosure (WCAG 1.4.13)
  target.addEventListener('focusout', onReset);
  target.addEventListener('pointerleave', onReset, true);
  return () => {
    target.removeEventListener('pointerup', onPointer);
    doc.removeEventListener('keydown', onKey);
    target.removeEventListener('focusout', onReset);
    target.removeEventListener('pointerleave', onReset, true);
  };
}

/** Render HTML (already escaped by the caller) into a target element. */
export function replaceWithHtml(target, html) {
  const template = target.ownerDocument.createElement('template');
  template.innerHTML = html;
  target.replaceChildren(template.content);
}
