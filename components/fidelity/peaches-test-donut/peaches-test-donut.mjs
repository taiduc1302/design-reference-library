/**
 * Peaches test donut - source adaptation (VF-04, P3).
 *
 * Adapted from "The World of Peaches" by Gus Bavia (MIT License, Copyright (c)
 * 2026 Gus Bavia): gusbavia/the-world-of-peaches at
 * 0692068e53acf75550c0290824f0fc0aa6090a8a, measure "_Test Donut SVG"
 * (dax/_Test-Donut-SVG.dax). The author named it a test: a static 400 x 400 SVG
 * donut (four stroked arcs on one r = 90 circle, a hole, "SHARE" and a value)
 * that no report page uses. The measure has no VARs; the model below derives the
 * hard-coded dash arrays from segment values the way the numbers were built
 * (lengths on a 565-unit circumference: 216 + 126 + 90 + 133).
 */
import { escapeHtml, idStem } from '../peaches-kpi-row/peaches-kpi-row.mjs';

export const SOURCE = Object.freeze({
  repository: 'gusbavia/the-world-of-peaches',
  commit: '0692068e53acf75550c0290824f0fc0aa6090a8a',
  paths: Object.freeze(['dax/_Test-Donut-SVG.dax', 'html-components/_Test-Donut-SVG.html']),
  license: 'MIT',
  copyright: 'Copyright (c) 2026 Gus Bavia',
  status: 'TEST_DRAFT',
  referenceSize: Object.freeze({ width: 400, height: 400 }),
});

/** Ring constants of the measure: radius 90, stroke 24, dash lengths on 565 units (2πr = 565.49, truncated by the author). */
export const DONUT = Object.freeze({ cx: 150, cy: 150, r: 90, strokeWidth: 24, circumference: 565, holeRadius: 65 });
/** Arc colours in source order. */
export const SEGMENT_COLORS = Object.freeze(['rgba(201,106,58,0.35)', 'rgba(232,144,106,0.25)', 'rgba(242,191,160,0.2)', 'rgba(212,137,42,0.2)']);

/** Largest-remainder rounding of shares to whole units that sum to `total` (ties: earlier segment first). */
export function apportion(values, total) {
  const sum = values.reduce((s, v) => s + v, 0);
  const exact = values.map((v) => (v / sum) * total);
  const out = exact.map(Math.floor);
  let left = total - out.reduce((s, v) => s + v, 0);
  const order = exact.map((x, i) => ({ i, rem: x - Math.floor(x) })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; out[i] += 1; left -= 1; }
  return out;
}

/**
 * @param {object} [input]
 * @param {{label: string, value: number}[]} input.segments  1-4 parts (> 0), drawn clockwise from 3 o'clock in the source colours
 * @param {string} [input.label='SHARE']  small caption
 * @param {string} input.valueText  the centre figure (static "63.2%" in the source; not derived from the segments)
 */
export function computeDonutModel(input) {
  if (!input || typeof input !== 'object') throw new TypeError('input must be an object');
  const segs = input.segments;
  if (!Array.isArray(segs) || segs.length < 1 || segs.length > SEGMENT_COLORS.length) throw new RangeError(`segments must contain 1-${SEGMENT_COLORS.length} parts`);
  segs.forEach((s, i) => {
    if (typeof s?.label !== 'string' || !s.label.trim()) throw new TypeError(`segments[${i}].label must be a non-empty string`);
    if (typeof s.value !== 'number' || !Number.isFinite(s.value)) throw new TypeError(`segments[${i}].value must be a finite number`);
    if (s.value <= 0) throw new RangeError(`segments[${i}].value must be a positive number`);
  });
  const total = segs.reduce((s, x) => s + x.value, 0);
  if (!Number.isFinite(total)) throw new RangeError('segments: the sum of the values is too large');
  const label = input.label ?? 'SHARE';
  if (typeof label !== 'string') throw new TypeError('label must be a string');
  if (typeof input.valueText !== 'string' || !input.valueText.trim()) throw new TypeError('valueText must be a non-empty string');
  const lengths = apportion(segs.map((s) => s.value), DONUT.circumference);
  let offset = 0;
  const arcs = segs.map((s, i) => {
    const arc = { label: s.label, value: s.value, color: SEGMENT_COLORS[i], length: lengths[i], dasharray: `${lengths[i]} ${DONUT.circumference - lengths[i]}`, dashoffset: offset === 0 ? '0' : String(-offset) };
    offset += lengths[i];
    return arc;
  });
  return { arcs, label, valueText: input.valueText, total };
}

let counter = 0;
/** The measure's <svg> element (same elements, attributes and indentation), plus a title for assistive technology. */
export function donutSvg(input, options = {}) {
  const { idPrefix } = options ?? {};
  const m = computeDonutModel(input);
  const id = idStem(idPrefix, idPrefix == null ? `wtd-${++counter}` : null); // the title's id: a fixed one would repeat on a page with two drawings
  const e = escapeHtml;
  const parts = m.arcs.map((a) => `${a.label} ${Math.round((a.value / m.total) * 1000) / 10}%`).join(', ');
  return `<svg class="wtd-svg" width='300' height='300' viewBox='0 0 300 300' role="img" aria-labelledby="${id}-t">`
    + `<title id="${id}-t">${e(`${[m.label.trim(), m.valueText].filter(Boolean).join(' ')}. ${parts}`)}</title>\n`
    + m.arcs.map((a) => `  <circle cx='150' cy='150' r='90' fill='none' stroke='${a.color}' stroke-width='24' stroke-dasharray='${a.dasharray}' stroke-dashoffset='${a.dashoffset}'/>\n`).join('')
    + "  <circle cx='150' cy='150' r='65' fill='rgba(55,42,35,1)'/>\n"
    + `  <text x='150' y='140' text-anchor='middle' fill='rgba(255,255,255,0.3)' font-size='11' font-family='Jost' letter-spacing='2'>${e(m.label)}</text>\n`
    + `  <text x='150' y='165' text-anchor='middle' fill='white' font-size='24' font-family='Cormorant Garamond' font-weight='600' opacity='0.7'>${e(m.valueText)}</text>\n`
    + '</svg>';
}

/** The measure's 400 x 400 tile (`.wtd`) with the donut. */
export function renderTestDonut(input, options = {}) {
  return `<figure class="wtd" data-status="test-draft">\n${donutSvg(input, options)}\n</figure>`;
}

export function mountTestDonut(target, input, options = {}) {
  if (!target || typeof target.replaceChildren !== 'function') throw new TypeError('target must be a DOM element');
  const render = (data) => {
    const t = target.ownerDocument.createElement('template');
    t.innerHTML = renderTestDonut(data, options); // all text escaped
    target.replaceChildren(t.content);
  };
  render(input);
  return { update: render, destroy() { target.replaceChildren(); } };
}
